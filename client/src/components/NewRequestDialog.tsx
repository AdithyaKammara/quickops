import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SKILLS, type OpsRequest } from '../../../shared/types.ts';
import { fieldErrors, newRequestSchema } from '../../../shared/validation.ts';
import { ApiError, createRequest, messageOf } from '../api.ts';
import { points, PRIORITY_LABELS, SKILL_LABELS } from '../labels.ts';

interface Props {
  onClose: () => void;
  onCreated: (request: OpsRequest) => void;
}

const EMPTY = { title: '', priority: '', skill: '', effortPoints: '' };
type FieldName = keyof typeof EMPTY;
const FIELD_ORDER = Object.keys(EMPTY) as FieldName[];

export function NewRequestDialog({ onClose, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function change(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors(({ [name]: _cleared, ...rest }) => rest);
  }

  function showErrors(fields: Record<string, string>) {
    setErrors(fields);
    const first = FIELD_ORDER.find((name) => fields[name]);
    if (first) document.getElementById(`new-${first}`)?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    const parsed = newRequestSchema.safeParse({
      title: values.title,
      priority: Number(values.priority),
      skill: values.skill,
      effortPoints: Number(values.effortPoints),
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      if (!values.title.trim()) fields.title = 'Enter a title.';
      if (!values.priority) fields.priority = 'Choose a priority.';
      if (!values.skill) fields.skill = 'Choose a skill.';
      if (!values.effortPoints) fields.effortPoints = 'Choose an effort.';
      showErrors(fields);
      return;
    }
    setSaving(true);
    try {
      onCreated(await createRequest(parsed.data));
    } catch (error) {
      setSaving(false);
      setFailure(messageOf(error));
      if (error instanceof ApiError) showErrors(error.fields);
    }
  }

  const field = (name: FieldName) => ({
    id: `new-${name}`,
    value: values[name],
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `new-${name}-error` : undefined,
  });

  const select = (name: FieldName, options: { value: string | number; label: string }[]) => (
    <select {...field(name)} onChange={(event) => change(name, event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );

  return (
    <dialog ref={dialog} aria-labelledby="new-heading" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <h2 id="new-heading">Add request</h2>
        {failure && (
          <p className="notice notice-error" role="alert">
            {failure}
          </p>
        )}

        <Field name="title" label="Title" error={errors.title}>
          <input
            {...field('title')}
            type="text"
            autoComplete="off"
            placeholder="Export job times out"
            onChange={(event) => change('title', event.target.value)}
          />
        </Field>
        <div className="field-row">
          <Field name="priority" label="Priority" error={errors.priority}>
            {select('priority', ([1, 2, 3] as const).map((p) => ({ value: p, label: `${p} ${PRIORITY_LABELS[p]}` })))}
          </Field>
          <Field name="skill" label="Skill" error={errors.skill}>
            {select('skill', SKILLS.map((s) => ({ value: s, label: SKILL_LABELS[s] })))}
          </Field>
          <Field name="effortPoints" label="Effort" error={errors.effortPoints}>
            {select('effortPoints', [1, 2, 3, 4, 5].map((n) => ({ value: n, label: points(n) })))}
          </Field>
        </div>

        <div className="actions">
          <button type="button" className="button button-quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-main" disabled={saving}>
            {saving ? 'Adding…' : 'Add request'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Field(props: { name: FieldName; label: string; error: string | undefined; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={`new-${props.name}`}>{props.label}</label>
      {props.children}
      {props.error && (
        <p className="field-error" id={`new-${props.name}-error`}>
          {props.error}
        </p>
      )}
    </div>
  );
}
