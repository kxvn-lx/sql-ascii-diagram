type CommandButtonProps = { label: string; title?: string; onClick: () => void }

export function CommandButton({ label, title, onClick }: CommandButtonProps) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="cursor-pointer border-(--fg) px-2 uppercase not-last:border-r-2 hover:bg-(--fg) hover:text-(--bg) active:bg-(--dim)"
    >
      {label}
    </button>
  )
}
