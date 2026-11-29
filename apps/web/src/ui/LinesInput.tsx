import { useState } from 'react';

import { TextArea } from './Field';

interface Props {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
}

/** Um item por linha. O texto digitado é preservado enquanto se escreve. */
export function LinesInput({ label, value, onChange, error }: Props) {
  const [text, setText] = useState(() => value.join('\n'));

  return (
    <TextArea
      label={label}
      hint="Um item por linha"
      error={error}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(
          event.target.value
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}
