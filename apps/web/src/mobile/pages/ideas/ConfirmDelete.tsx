import { useState } from "react";

/** A quiet Delete button that asks once before it deletes. */
export function ConfirmDelete({ what, onDelete }: { what: string; onDelete: () => void | Promise<void> }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="mi-del" onClick={() => setAsking(true)}>
        Delete {what}
      </button>
    );
  return (
    <div className="mi-ask" role="alertdialog" aria-label={`Delete this ${what}?`}>
      <p>Delete this {what}? This can't be undone.</p>
      <div className="mi-ask-b">
        <button className="m-big quiet" onClick={() => setAsking(false)}>
          Keep
        </button>
        <button className="m-big" onClick={() => void onDelete()}>
          Delete
        </button>
      </div>
    </div>
  );
}
