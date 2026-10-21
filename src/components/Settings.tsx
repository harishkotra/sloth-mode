import { useEffect, useState } from 'react';
import { defaultConfig, saveConfig, type LlmConfig } from '../lib/llm';

interface Props {
  cfg: LlmConfig;
  onClose: () => void;
  onSave: (cfg: LlmConfig) => void;
}

interface Health {
  ok: boolean;
  base?: string;
  models?: string[];
  detail?: string;
}

export default function Settings({ cfg, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<LlmConfig>(cfg);
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const check = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/health');
      setHealth(await res.json());
    } catch (err) {
      setHealth({ ok: false, detail: String(err) });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="settings">
        <header>
          <h3>Where the sloth lives</h3>
          <button className="btn btn-tiny" onClick={onClose} aria-label="close">
            close
          </button>
        </header>

        <p className="fineprint">
          Default is a local Ollama server with an open-weight Gemma model. Nothing you paste here leaves the machine.
          Point it at any OpenAI-compatible endpoint and the key stays in this browser.
        </p>

        <label className="field-label" htmlFor="model">
          model
        </label>
        <input
          id="model"
          className="input"
          value={draft.model}
          onChange={(event) => setDraft({ ...draft, model: event.target.value })}
          placeholder="gemma3:4b"
        />

        <label className="field-label" htmlFor="base">
          base url (blank uses the server default)
        </label>
        <input
          id="base"
          className="input"
          value={draft.baseUrl}
          onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })}
          placeholder="http://localhost:11434/v1"
        />

        <label className="field-label" htmlFor="key">
          api key (optional, never sent anywhere else)
        </label>
        <input
          id="key"
          className="input"
          type="password"
          value={draft.apiKey}
          onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })}
          placeholder="leave blank for local models"
        />

        <label className="field-label" htmlFor="pace">
          sloth pace · {draft.pace} tokens a second
        </label>
        <input
          id="pace"
          className="range"
          type="range"
          min={2}
          max={60}
          step={1}
          value={draft.pace}
          onChange={(event) => setDraft({ ...draft, pace: Number(event.target.value) })}
        />
        <p className="fineprint">
          The generation is real either way. This only changes how slowly you are allowed to watch it, which is the
          point of the thing.
        </p>

        <div className="modal-row">
          <button className="btn btn-quiet" onClick={check} disabled={checking}>
            {checking ? 'checking' : 'Test the server'}
          </button>
          {health && (
            <span className={`health ${health.ok ? 'ok' : 'bad'}`}>
              {health.ok ? `awake at ${health.base}` : `asleep: ${health.detail}`}
              {health.ok && health.models?.length ? ` · ${health.models.slice(0, 4).join(', ')}` : ''}
            </span>
          )}
        </div>

        <div className="modal-row">
          <button
            className="btn btn-primary"
            onClick={() => {
              saveConfig(draft);
              onSave(draft);
            }}
          >
            Save
          </button>
          <button className="btn btn-quiet" onClick={() => setDraft({ ...defaultConfig })}>
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
