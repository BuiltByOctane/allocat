"use client";

/** "Transport deleted · Undo", above the keyboard and the screen edge. */
export function UndoBar({ name, onUndo }: { name: string; onUndo: () => void }) {
  return (
    <div className="edit-undo" role="status">
      <span>{name} deleted</span>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
