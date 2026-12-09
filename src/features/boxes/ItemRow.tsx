import { useState, type FormEvent } from 'react';
import type { Item } from '../../db/types';
import { db } from '../../db/schema';
import { changeQuantity, deleteItem, restoreItem, updateItem } from '../../db/actions';
import { useUndo } from '../../components/undoContext';

const btn =
  'flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 text-xl font-semibold active:bg-slate-100';

export function ItemRow({ item }: { item: Item }) {
  const [editing, setEditing] = useState(false);
  const showUndo = useUndo();

  async function onQuantity(delta: number) {
    const before = item;
    const quantity = await changeQuantity(db, item.id, delta);
    showUndo({
      key: `quantity:${item.id}`,
      message: `${item.name}: ora ×${quantity}`,
      undo: () => restoreItem(db, before),
    });
  }

  async function onDelete() {
    const before = item;
    await deleteItem(db, item.id);
    showUndo({ message: `«${item.name}» eliminato.`, undo: () => restoreItem(db, before) });
  }
  const [name, setName] = useState(item.name);
  const [tags, setTags] = useState(item.tags.join(', '));

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await updateItem(db, item.id, {
      name: name.trim(),
      tags: [
        ...new Set(
          tags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      ],
    });
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="p-3">
        <form onSubmit={(e) => void onSave(e)} className="space-y-2">
          <label className="block text-sm">
            Nome
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block min-h-12 w-full rounded-lg border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            Etichette di ricerca (separate da virgola)
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              className="mt-1 block min-h-12 w-full rounded-lg border border-slate-300 px-3"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-12 rounded-lg bg-brand-600 px-4 font-medium text-on-accent"
            >
              Salva
            </button>
            <button type="button" onClick={() => setEditing(false)} className="min-h-12 px-4">
              Annulla
            </button>
            <button
              type="button"
              onClick={() => void onDelete()}
              className="ml-auto min-h-12 px-4 font-medium text-red-700"
            >
              Elimina capo
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className={`flex items-center gap-2 p-2 ${item.quantity === 0 ? 'opacity-60' : ''}`}>
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="min-h-12 min-w-0 flex-1 text-left"
        aria-label={`Modifica ${item.name}`}
      >
        <span className="block break-words">{item.name}</span>
        {item.tags.length > 0 && (
          <span className="block text-xs text-slate-600">
            {item.tags.map((t) => `#${t}`).join(' ')}
          </span>
        )}
      </button>
      <button
        type="button"
        className={btn}
        aria-label={`Diminuisci ${item.name}`}
        disabled={item.quantity === 0}
        onClick={() => void onQuantity(-1)}
      >
        −
      </button>
      <span className="w-8 text-center text-lg font-semibold tabular-nums" data-testid="quantity">
        {item.quantity}
      </span>
      <button
        type="button"
        className={btn}
        aria-label={`Aumenta ${item.name}`}
        onClick={() => void onQuantity(1)}
      >
        +
      </button>
    </li>
  );
}
