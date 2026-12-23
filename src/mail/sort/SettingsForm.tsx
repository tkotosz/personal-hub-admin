import { useEffect, useState } from 'react';
import { Hand } from 'lucide-react';
import { DeckSettings, Group, SwitchRow } from '@tkotosz/deck-kit';
import { createLabel, loadLabels, problemText } from './api.ts';
import { mailEditor, type LabelMaker } from './PilePages.tsx';
import { restoreSettings } from './settings.ts';
import type { GmailLabel, Pile, Settings } from './types.ts';

export function SettingsForm({
  token,
  settings,
  onChange,
  onClose,
  onGuide,
}: {
  token: string;
  settings: Settings;
  /** Applies and stores changed settings. */
  onChange(settings: Settings): void;
  onClose(): void;
  /** Shows the swipe guide over Settings. */
  onGuide(): void;
}) {
  /** The owner's labels, or null while they load. */
  const [labels, setLabels] = useState<GmailLabel[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    loadLabels(token).then(
      (found) => {
        if (current) setLabels(found);
      },
      () => {
        if (!current) return;
        setLabels([]);
        setProblem('Your Gmail labels could not be loaded.');
      },
    );
    return () => {
      current = false;
    };
  }, [token]);

  const makeLabel: LabelMaker = async (name) => {
    const existing = (labels ?? []).find((label) => label.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing;
    try {
      const created = await createLabel(token, name);
      setLabels((current) => [...(current ?? []), created]);
      setProblem(null);
      return created;
    } catch (error) {
      setProblem(`The label could not be created. ${problemText(error)}`);
      throw error;
    }
  };

  return (
    <DeckSettings<Pile, Settings>
      settings={settings}
      problem={problem}
      onChange={(next) => onChange(restoreSettings(next))}
      onClose={onClose}
      editor={mailEditor(labels ?? [], makeLabel)}
      extras={(draft, setDraft) => (
        <Group title="Mail">
          <SwitchRow
            title="Load images in emails automatically"
            value="Loading images lets senders see when you open their email."
            checked={draft.loadImages}
            onChange={(checked) => setDraft({ ...draft, loadImages: checked })}
          />
          <button type="button" className="row" onClick={onGuide}>
            <Hand size={20} aria-hidden="true" className="row-lead" />
            <span className="row-title">How to sort</span>
          </button>
        </Group>
      )}
    />
  );
}
