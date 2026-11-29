import { useEffect, useState } from 'react';

import { inputClass } from '../../ui/input-class';

const DEBOUNCE_MS = 350;

/** Busca que espera a pessoa parar de digitar. */
export function SearchInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);

  // O valor mudou por fora (voltar do navegador, limpar filtros).
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onChange(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);

  return (
    <input
      type="search"
      aria-label="Buscar por título ou empresa"
      placeholder="Buscar por título ou empresa"
      maxLength={100}
      className={inputClass}
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}
