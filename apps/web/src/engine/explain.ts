import type { Lang } from '../i18n';
import type { Finding } from './analyze';
import { findingCopy } from './copy';
import type { SnippetRun } from './run';

export interface Autopsy {
  buildingId: string | null; // function (snippet) or file (project) that collapsed
  title: string;
  what: string;
  why: string;
  fix: string;
  line: number | null;
  related: Finding[];
}

export function explainRun(run: SnippetRun, lang: Lang): Autopsy | null {
  const tr = lang === 'tr';
  const f = run.failure;
  const findings = run.report.findings;

  if (run.outcome === 'syntax') {
    const s = findings[0];
    const c = findingCopy(s, lang);
    return {
      buildingId: null,
      title: c.title,
      what: c.why,
      why: tr ? 'Ayrıştırılamayan kod hiç çalıştırılamaz.' : 'Code that does not parse cannot run at all.',
      fix: c.fix,
      line: s.line,
      related: []
    };
  }
  if (!f) return null;

  const id = f.id;
  const fn = id ? `\`${id.replace(/#\d+$/, '')}\`` : tr ? 'Kod' : 'The code';
  const msg = f.error.message;
  const line = f.error.line;
  const raceFinding = findings.find((x) => x.rule === 'race-rmw');
  const relatedTo = (bid: string | null) => findings.filter((x) => x.fnId === bid && x.severity !== 'info');
  const base = { buildingId: id, line, related: relatedTo(id) };

  let m: RegExpExecArray | null;

  if (f.kind === 'assert' && raceFinding) {
    const c = findingCopy(raceFinding, lang);
    return {
      buildingId: raceFinding.fnId,
      title: tr ? 'Yarış durumu' : 'Race condition',
      what: tr
        ? `Bir değişmez kural bozuldu: “${msg}”. Eşzamanlı iki çağrı da sonucunu yazmadan önce kontrolü geçti.`
        : `An invariant broke: “${msg}”. Two concurrent calls both passed the check before either one wrote its result.`,
      why: c.why,
      fix: c.fix,
      line: raceFinding.line,
      related: relatedTo(raceFinding.fnId).filter((x) => x !== raceFinding)
    };
  }

  if (f.kind === 'loop' || f.error.name === 'InfiniteLoop') {
    return tr
      ? {
          ...base,
          title: 'Sonsuz döngü',
          what: `${fn} bir döngüye girdi; döngü bir saniyeden uzun süre döndü ve hiç bitmedi.`,
          why: 'Döngü koşulu döngünün içinde hiç değişmiyor; çıkışa asla ulaşılmıyor ve iş parçacığı donuyor.',
          fix: 'Döngüyü çıkışına doğru ilerlet (koşulun kontrol ettiği değişkeni güncelle) ve en fazla deneme sınırı ekle.'
        }
      : {
          ...base,
          title: 'Infinite loop',
          what: `${fn} entered a loop that kept spinning for over a second and never finished.`,
          why: 'The loop condition never changes inside the loop body, so the exit is never reached and the thread freezes.',
          fix: 'Make the loop move toward its exit (update the variable the condition checks) and add a max-attempt guard.'
        };
  }

  if (f.kind === 'hang') {
    return tr
      ? {
          ...base,
          title: 'Hiç bitmedi',
          what: `${fn} başladı ama 3 saniye sonra hâlâ bekliyordu.`,
          why: 'Hiç sonuçlanmayan bir promise bekliyor (eksik bir resolve() çağrısı, hiç tetiklenmeyen bir olay ya da bırakılmayan bir kilit).',
          fix: 'Her yolun promise’i resolve ya da reject ettiğinden emin ol ve dış beklemelere zaman aşımı ekle.'
        }
      : {
          ...base,
          title: 'Never finished',
          what: `${fn} started but was still waiting after 3 seconds.`,
          why: 'It awaits a promise that never resolves or rejects (a missing resolve() call, an event that never fires, or a lock that is never released).',
          fix: 'Make sure every path resolves or rejects the promise, and add a timeout around external waits.'
        };
  }

  if (f.kind === 'unresponsive') {
    return {
      ...base,
      related: [],
      ...(tr
        ? {
            title: 'İzole alanı dondurdu',
            what: 'Kod iş parçacığını o kadar kilitledi ki döngü bekçisi bile haber veremedi.',
            why: 'Genellikle sıkı bir senkron döngü ya da çok büyük bir bellek ayırma.',
            fix: 'Koşulu hiç değişmeyen döngülere ve sınırsız büyüyen verilere bak.'
          }
        : {
            title: 'Froze the sandbox',
            what: 'The code blocked the thread so hard that even the loop watchdog could not report back.',
            why: 'Usually a tight synchronous loop or a huge allocation.',
            fix: 'Look for loops whose condition never changes and for unbounded data growth.'
          })
    };
  }

  if (f.kind === 'assert') {
    return tr
      ? {
          ...base,
          title: 'Değişmez kural bozuldu',
          what: `${fn} içinde bir doğrulama başarısız oldu: “${msg}”.`,
          why: 'Program, kendi kontrollerine göre imkânsız olması gereken bir duruma ulaştı — bu değeri üreten mantık hatalı.',
          fix: 'Doğrulanan değerin nerede hesaplandığını geriye doğru izle ve o adımı düzelt.'
        }
      : {
          ...base,
          title: 'Invariant broken',
          what: `An assertion failed in ${fn}: “${msg}”.`,
          why: 'The program reached a state its own checks say should be impossible — the logic that produced this value is wrong.',
          fix: 'Trace back where the asserted value is computed and fix that step.'
        };
  }

  if ((m = /Cannot read propert(?:y|ies) of (undefined|null) \(reading '([^']+)'\)/.exec(msg))) {
    return tr
      ? {
          ...base,
          title: 'Boş değere erişim (null)',
          what: `${fn}, ${m[1]} olan bir değerden \`.${m[2]}\` okumaya çalıştı.`,
          why: `Yukarıdaki bir adım ${m[1]} döndürdü (eksik bir alan, sonuç bulamayan bir arama ya da verilmemiş bir argüman) ve kod bu değerin hep var olduğunu varsaydı.`,
          fix: `Kullanmadan önce değeri kontrol et — \`deger?.${m[2]} ?? varsayilan\` ya da değer yoksa erken dön.`
        }
      : {
          ...base,
          title: 'Null dereference',
          what: `${fn} tried to read \`.${m[2]}\` from a value that was ${m[1]}.`,
          why: `Something upstream returned ${m[1]} (a missing field, a failed lookup, an absent argument) and the code assumed it always exists.`,
          fix: `Check the value before using it — \`value?.${m[2]} ?? fallback\`, or return early when it is missing.`
        };
  }

  if (f.error.name === 'RangeError' && /call stack/i.test(msg)) {
    const fnLine = run.report.functions.find((x) => x.id === id)?.line ?? line;
    return tr
      ? {
          ...base,
          line: fnLine,
          title: 'Sonsuz özyineleme',
          what: `${fn} çağrı yığını taşana kadar kendini çağırmaya devam etti.`,
          why: 'Ya durma koşulu yok ya da veri kendi üzerine dönüyor (bir döngü), bu yüzden durma koşuluna hiç ulaşılmıyor.',
          fix: 'Bir durma koşulu ekle ve döngü içerebilecek ağaç/graf yapılarında ziyaret edilenleri bir Set ile takip et.'
        }
      : {
          ...base,
          line: fnLine,
          title: 'Infinite recursion',
          what: `${fn} kept calling itself until the call stack overflowed.`,
          why: 'Either there is no base case, or the data loops back on itself (a cycle) so the base case is never reached.',
          fix: 'Add a base case and track visited items (a Set) when walking graphs or trees that may contain cycles.'
        };
  }

  if ((m = /(\S+) is not a function/.exec(msg))) {
    return tr
      ? {
          ...base,
          title: 'Fonksiyon olmayan bir şey çağrıldı',
          what: `${fn}, \`${m[1]}\` değerini çağırdı ama bu bir fonksiyon değil.`,
          why: 'İsim yanlış yazılmış, import hatalı ya da değer o anda undefined.',
          fix: 'O ismin çalışma anında gerçekte ne tuttuğunu kontrol et (yazım hatası, yanlış export ya da henüz atanmamış).'
        }
      : {
          ...base,
          title: 'Called a non-function',
          what: `${fn} called \`${m[1]}\`, but it is not a function.`,
          why: 'The name is misspelled, the import is wrong, or the value is undefined at that moment.',
          fix: 'Check what that name actually holds at runtime (typo, wrong export, or not yet initialised).'
        };
  }

  if ((m = /(\S+) is not defined/.exec(msg))) {
    return tr
      ? {
          ...base,
          title: 'Tanımsız değişken',
          what: `${fn}, kapsamda olmayan \`${m[1]}\` adını kullanıyor.`,
          why: 'Yazım hatası, eksik bir import ya da başka bir kapsamda tanımlanmış bir değişken.',
          fix: `\`${m[1]}\` adını tanımla ya da import et, veya yazımını düzelt.`
        }
      : {
          ...base,
          title: 'Missing variable',
          what: `${fn} uses \`${m[1]}\`, which does not exist in scope.`,
          why: 'A typo, a missing import, or a variable declared in a different scope.',
          fix: `Declare or import \`${m[1]}\`, or fix the spelling.`
        };
  }

  if (f.error.name === 'ModuleUnavailable') {
    const mod = /'([^']+)'/.exec(msg)?.[1] ?? '?';
    return {
      ...base,
      related: [],
      ...(tr
        ? {
            title: 'Modül gerekiyor',
            what: `İzole alan '${mod}' modülünü yükleyemiyor.`,
            why: 'Tarayıcıdaki izole alan tek başına çalışan bir kod parçasını çalıştırır; npm paketi kuramaz.',
            fix: 'Bağımlılık için küçük bir taklit (stub) yaz ya da projenin tamamını GitHub / ZIP ile tara (statik otopsi).'
          }
        : {
            title: 'Needs a module',
            what: `The sandbox can't load '${mod}'.`,
            why: 'The browser sandbox runs a single self-contained snippet; it cannot install npm packages.',
            fix: 'Inline a small stub for the dependency, or scan the whole project through GitHub / ZIP (static autopsy).'
          })
    };
  }

  return tr
    ? {
        ...base,
        title: `Yakalanmayan ${f.error.name}`,
        what: `${fn} hata fırlattı: “${msg}”.`,
        why: 'Çağrı yolundaki hiçbir şey bu hatayı yakalamadı; hata en üste kadar çıktı ve programı durdurdu.',
        fix: 'Hatalı durumu oluştuğu yerde ele al ya da hatayı toparlayabilecek bir seviyede yakala.'
      }
    : {
        ...base,
        title: `Uncaught ${f.error.name}`,
        what: `${fn} threw: “${msg}”.`,
        why: 'Nothing on the call path caught this error, so it propagated to the top and stopped the program.',
        fix: 'Handle the failing case where it happens, or catch the error at a level that can recover.'
      };
}

export function explainFinding(f: Finding, buildingId: string, related: Finding[], lang: Lang): Autopsy {
  const c = findingCopy(f, lang);
  return { buildingId, title: c.title, what: c.why, why: '', fix: c.fix, line: f.line, related };
}
