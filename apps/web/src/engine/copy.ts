import type { Lang } from '../i18n';
import type { Finding } from './analyze';

export interface Copy {
  title: string;
  why: string;
  fix: string;
}

const code = (s: string) => `\`${s}\``;

/** Human text for a static finding, in the chosen language. */
export function findingCopy(f: Finding, lang: Lang): Copy {
  const p = f.params;
  const fnEn = p.fn || 'top-level code';
  const fnTr = p.fn || 'üst seviye kod';
  const tr = lang === 'tr';
  switch (f.rule) {
    case 'race-rmw':
      return tr
        ? {
            title: 'Yarış durumu: oku → await → yaz',
            why: `${fnTr}, ${code(p.key)} değerini okuyor, sonra bekliyor (await), sonra geri yazıyor. Beklerken başka bir çağrı ${code(p.key)} değerini değiştirebilir — yazma işlemi onu eski bir değerle sessizce ezer.`,
            fix: `${code(p.key)} değerini await'ten önce atomik olarak güncelle (önce ayır/azalt, hata olursa geri al) ya da bu bölümü kaynağa özel bir kilitle koru.`
          }
        : {
            title: 'Race condition: read → await → write',
            why: `${fnEn} reads ${code(p.key)}, then awaits, then writes it back. While it waits, another call can change ${code(p.key)} — the write silently overwrites it with a stale value.`,
            fix: `Update ${code(p.key)} atomically before the await (e.g. reserve/decrement first, roll back on failure) or guard the section with a lock keyed by the resource.`
          };
    case 'syntax':
      return tr
        ? {
            title: 'Kod ayrıştırılamıyor',
            why: `Ayrıştırıcı durdu: ${p.msg}. Sözdizimi düzelene kadar bu dosyadaki hiçbir şey çalışamaz.`,
            fix: 'İşaretli satırdaki sözdizimi hatasını düzelt (eksik parantez, fazladan karakter ya da desteklenmeyen sözdizimi).'
          }
        : {
            title: 'Does not parse',
            why: `The parser stopped: ${p.msg}. Nothing in this file can run until the syntax is fixed.`,
            fix: 'Fix the syntax error at the marked line (missing bracket, stray character or unsupported syntax).'
          };
    case 'infinite-loop':
      return tr
        ? {
            title: 'Çıkışı olmayan döngü',
            why: `Bu döngünün koşulu hep doğru ve içinde break, return ya da throw yok; bu yüzden ${fnTr} hiç bitmez ve iş parçacığını dondurur.`,
            fix: 'Döngüye gerçek bir çıkış ver: değişen bir koşul, en fazla deneme sayacı ya da bir break.'
          }
        : {
            title: 'Loop with no way out',
            why: `This loop's condition is always true and its body has no break, return or throw, so ${fnEn} never finishes and freezes the thread.`,
            fix: 'Give the loop a real exit: a condition that changes, a max-attempt counter, or a break.'
          };
    case 'swallowed-error':
      return tr
        ? {
            title: 'Hata sessizce yutuluyor',
            why: 'Bu catch bloğu boş: burada bir şey ters giderse program bozuk durumda devam eder ve kimse fark etmez.',
            fix: 'Hatayı logla, yeniden fırlat ya da açık bir hata değeri döndür.'
          }
        : {
            title: 'Error swallowed silently',
            why: 'This catch block is empty: if something fails here, the program continues in a broken state and nobody ever hears about it.',
            fix: 'Log the error, rethrow it, or return an explicit failure value.'
          };
    case 'unsafe-eval':
      return tr
        ? {
            title: 'Metni kod olarak çalıştırıyor',
            why: 'eval / new Function rastgele metni çalıştırır. Bu metnin herhangi bir kısmı dışarıdan geliyorsa kod enjeksiyonu açığıdır.',
            fix: 'Açık bir mantıkla değiştir (eşleme tabloları, veri için JSON.parse).'
          }
        : {
            title: 'Runs strings as code',
            why: 'eval / new Function executes arbitrary text. If any part of that string comes from input, it is a code-injection hole.',
            fix: 'Replace with explicit logic (lookup tables, JSON.parse for data).'
          };
    case 'unguarded-parse':
      return tr
        ? {
            title: 'JSON.parse hata fırlatabilir',
            why: 'Bozuk veri gelirse JSON.parse hata fırlatır ve etrafında try/catch yok — tek bir hatalı veri çağıranı çökertir.',
            fix: 'try/catch ile sar ve geçersiz veriyi açıkça ele al.'
          }
        : {
            title: 'JSON.parse can throw',
            why: 'Malformed input makes JSON.parse throw, and there is no try/catch around it — one bad payload crashes the caller.',
            fix: 'Wrap it in try/catch and handle invalid input explicitly.'
          };
    case 'maybe-undefined':
      return tr
        ? {
            title: `${p.m}() sonucu kontrol edilmeden kullanılıyor`,
            why: `${p.m}() eşleşme bulamazsa undefined/null döner ve sonuç hemen kullanılıyor — ilk eşleşmeyen durumda TypeError olur.`,
            fix: 'Sonucu bir değişkene al, kontrol et (ya da `?.` kullan) ve "bulunamadı" durumunu ele al.'
          }
        : {
            title: `${p.m}() result used without a check`,
            why: `${p.m}() returns undefined/null when nothing matches, and the result is dereferenced immediately — that is a TypeError waiting for the first miss.`,
            fix: 'Store the result, check it (or use `?.`), and handle the "not found" case.'
          };
    case 'no-base-case':
      return tr
        ? {
            title: 'Durma koşulu olmayan özyineleme',
            why: `${fnTr} her zaman kendini çağırıyor ve hiç durmuyor; çağrı yığını taşana kadar büyür.`,
            fix: 'Kendini çağırmadan dönen bir koşul ekle (ve her çağrının o koşula yaklaştığından emin ol).'
          }
        : {
            title: 'Recursion without a base case',
            why: `${fnEn} always calls itself and never decides to stop, so the call stack grows until it overflows.`,
            fix: 'Add a condition that returns without recursing (and make sure each call moves toward it).'
          };
    case 'complexity':
      return tr
        ? {
            title: `Sallantılı temel (karmaşıklık ${p.n})`,
            why: `${fnTr} içinde ${p.n} karar yolu var. Hatalar, kimsenin test etmediği dallarda saklanır.`,
            fix: 'Her biri tek iş yapan küçük fonksiyonlara böl ve dalları testlerle kapsa.'
          }
        : {
            title: `Shaky foundation (complexity ${p.n})`,
            why: `${fnEn} has ${p.n} decision paths. Bugs hide in branches nobody tests.`,
            fix: 'Split it into smaller functions with one job each and cover the branches with tests.'
          };
    case 'ghost-note':
      return tr
        ? {
            title: `Unutulmuş ${p.tag} notu`,
            why: p.note ? `“${p.note}”` : 'Kodda yarım kalmış bir not.',
            fix: 'Çöz ya da takip edilen bir göreve dönüştür.'
          }
        : {
            title: `${p.tag} left behind`,
            why: p.note ? `“${p.note}”` : 'An unfinished note in the code.',
            fix: 'Resolve it or turn it into a tracked issue.'
          };
    default:
      return { title: f.rule, why: '', fix: '' };
  }
}

export function kiroPrompt(lang: Lang, name: string, items: Array<{ path: string; line: number; title: string; why: string; fix: string }>) {
  const lines = items.map((i) => `- ${i.path}:${i.line} — ${i.title}. ${i.why} ${lang === 'tr' ? 'Çözüm' : 'Fix'}: ${i.fix}`);
  return lang === 'tr'
    ? `Vivisect, ${name} içinde şu sorunları buldu. Her birini en küçük güvenli değişiklikle düzelt, sonra düzeltmeden önce başarısız olan ve sonra geçen bir regresyon testi ekle:\n\n${lines.join('\n')}\n`
    : `Vivisect found these problems in ${name}. Fix each one with the smallest safe change, then add a regression test that fails before the fix and passes after:\n\n${lines.join('\n')}\n`;
}
