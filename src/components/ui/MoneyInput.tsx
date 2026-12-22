import { useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from 'react';
import Input, { type InputProps } from './Input';
import { groupMoneyInput, moneyCaret, parseMoneyInput, parseMoneyPaste } from '@/utils/moneyFormatting';

type MoneyProps = {
  value: string | number;
  onValueChange: (value: string) => void;
  numeric?: boolean;
};
type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & MoneyProps;
type StyledProps = Omit<InputProps, 'value' | 'onChange' | 'type'> & MoneyProps;

function useMoneyInput({ value, onValueChange, numeric = false }: MoneyProps) {
  const external = String(value ?? '');
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const matches = draft !== null && (draft === external || (numeric && Number(draft) === Number(external)));
  const raw = editing && matches && draft !== null ? draft : external;
  const formatted = groupMoneyInput(raw);

  useLayoutEffect(() => {
    if (caret.current !== null && ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  function publish(next: string, offset: number) {
    setDraft(next);
    onValueChange(next === '.' && numeric ? '0.' : next);
    caret.current = moneyCaret(groupMoneyInput(next), offset);
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const next = parseMoneyInput(input.value);
    if (next === null) {
      input.value = formatted;
      return;
    }
    const offset = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/,/g, '').length;
    const kind = (event.nativeEvent as InputEvent).inputType;
    if (next === raw && input.value.length < formatted.length && (kind === 'deleteContentBackward' || kind === 'deleteContentForward')) {
      const index = kind === 'deleteContentBackward' ? offset - 1 : offset;
      if (index >= 0 && index < raw.length) {
        publish(raw.slice(0, index) + raw.slice(index + 1), index);
        return;
      }
    }
    publish(next, offset);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { selectionStart, selectionEnd } = event.currentTarget;
    if (selectionStart === null || selectionStart !== selectionEnd) return;
    const backspace = event.key === 'Backspace' && formatted[selectionStart - 1] === ',';
    const del = event.key === 'Delete' && formatted[selectionStart] === ',';
    if (!backspace && !del) return;
    event.preventDefault();
    const offset = formatted.slice(0, selectionStart).replace(/,/g, '').length;
    const index = backspace ? offset - 1 : offset;
    publish(raw.slice(0, index) + raw.slice(index + 1), index);
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = parseMoneyPaste(event.clipboardData.getData('text'));
    event.preventDefault();
    if (pasted === null) return;
    const input = event.currentTarget;
    const start = formatted.slice(0, input.selectionStart ?? 0).replace(/,/g, '').length;
    const end = formatted.slice(0, input.selectionEnd ?? formatted.length).replace(/,/g, '').length;
    const next = parseMoneyInput(raw.slice(0, start) + pasted + raw.slice(end));
    if (next !== null) publish(next, start + pasted.length);
  }

  return { ref, type: 'text' as const, inputMode: 'decimal' as const, value: formatted, onChange, onKeyDown, onPaste,
    onFocus: () => { setDraft(external); setEditing(true); },
    onBlur: () => { setEditing(false); setDraft(null); },
  };
}

export function MoneyInput({ value, onValueChange, numeric, onFocus, onBlur, ...props }: NativeProps) {
  const money = useMoneyInput({ value, onValueChange, numeric });
  return <input {...props} {...money} onFocus={event => { money.onFocus(); onFocus?.(event); }} onBlur={event => { money.onBlur(); onBlur?.(event); }} />;
}

export function MoneyField({ value, onValueChange, numeric, onFocus, onBlur, ...props }: StyledProps) {
  const money = useMoneyInput({ value, onValueChange, numeric });
  return <Input {...props} {...money} onFocus={event => { money.onFocus(); onFocus?.(event); }} onBlur={event => { money.onBlur(); onBlur?.(event); }} />;
}
