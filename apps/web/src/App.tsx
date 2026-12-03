import { useCallback, useEffect, useState } from 'react';
import { SettingsProvider } from './settings';
import { SpiderCursor } from './components/SpiderCursor';
import { Landing } from './components/Landing';
import { CodeStudio, type LabIntent } from './components/CodeStudio';
import { RaceStudio } from './RaceStudio';

type View = 'home' | 'case' | 'lab';

const viewFromHash = (): View => (location.hash === '#/case' ? 'case' : location.hash === '#/lab' ? 'lab' : 'home');

export default function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const [intent, setIntent] = useState<LabIntent>({ kind: 'sample', id: 'race' });
  const [labKey, setLabKey] = useState(0);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((v: View) => {
    const hash = v === 'home' ? '#/' : `#/${v}`;
    if (location.hash !== hash) location.hash = hash;
    setView(v);
  }, []);

  return (
    <SettingsProvider>
      {view === 'home' && (
        <Landing
          onOpenCase={() => go('case')}
          onOpenLab={(i) => {
            setIntent(i);
            setLabKey((k) => k + 1);
            go('lab');
          }}
        />
      )}
      {view === 'case' && <RaceStudio onHome={() => go('home')} />}
      {view === 'lab' && <CodeStudio key={labKey} intent={intent} onHome={() => go('home')} />}
      <SpiderCursor />
    </SettingsProvider>
  );
}
