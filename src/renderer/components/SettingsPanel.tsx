import React, { useState } from 'react';

const SettingsPanel: React.FC = () => {
  const [activeMode, setActiveMode] = useState<string>('focus');

  const handleModeChange = async (mode: string) => {
    await (window as any).lighthaus.recording.setMode(mode);
    setActiveMode(mode);
  };
  const handleGoogleConnect = async () => {
    try {
      console.log('[settings] starting Google OAuth...');
      const result = await (window as any).lighthaus.auth.startGoogle();
      console.log('[settings] OAuth result:', result);
      if (result?.success) {
        alert('Google connected successfully! Gmail and Calendar are now active.');
      } else {
        alert('Google connection failed: ' + (result?.error || 'Unknown error'));
      }
    } catch (err: any) {
      console.error('[settings] OAuth error:', err);
      alert('Error: ' + err.message);
    }
  };

  return (
    <section className="flex flex-col gap-6 max-w-2xl">
      <div className="flex justify-between items-end pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">Settings</h2>
      </div>
      <div className="bg-surface rounded-xl p-6 panel-border flex flex-col gap-4">
        <p className="font-mono text-xs text-primary font-bold uppercase tracking-widest">Google Account</p>
        <p className="text-sm text-on-surface-variant">Connect Gmail and Google Calendar to populate the Today panel.</p>
        <button
          onClick={handleGoogleConnect}
          className="w-fit flex items-center gap-3 bg-primary px-6 py-2.5 rounded-lg hover:brightness-110 transition-all active:scale-95"
        >
          <span className="material-symbols-outlined text-on-primary text-lg">account_circle</span>
          <span className="font-mono font-bold uppercase tracking-wide text-on-primary text-sm">Connect Google Account</span>
        </button>
      </div>
      <div className="bg-surface rounded-xl p-6 panel-border flex flex-col gap-4">
        <p className="font-mono text-xs text-primary font-bold uppercase tracking-widest">Recording Mode</p>
        <div className="flex gap-3">
          {['focus', 'ambient', 'call'].map((mode) => (
            <button
              key={mode}
              onClick={() => handleModeChange(mode)}
              className={`px-4 py-2 rounded-lg border-2 font-mono text-xs uppercase tracking-wider transition-all ${
                activeMode === mode
                  ? 'border-primary text-primary bg-primary/10'
                  : 'border-outline text-on-surface-variant hover:border-primary hover:text-primary'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default SettingsPanel;
