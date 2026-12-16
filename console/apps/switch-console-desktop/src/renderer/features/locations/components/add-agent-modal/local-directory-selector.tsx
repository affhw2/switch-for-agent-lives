import { Button } from '@switch-console/chat-ui/primitives/button';
import { useEffect, useState } from 'react';
import { rpc } from '@renderer/lib/ipc';
import { cn } from '@renderer/utils/utils';

interface LocalDirectorySelectorProps {
  title: string;
  message: string;
  path?: string;
  onPathChange: (path: string) => void;
  placeholder?: string;
  /** The text box's accessible name; the title is the dialog's. */
  ariaLabel?: string;
}

export function LocalDirectorySelector({
  title,
  message,
  onPathChange,
  path: pathProp,
  placeholder = 'Select a directory',
  ariaLabel = 'Directory',
}: LocalDirectorySelectorProps) {
  const [path, setPath] = useState<string>(pathProp || '');
  // The parent can change the path (a template can provide one), so a new prop
  // value replaces the local state. The local state holds what was typed or
  // chosen until the parent receives it.
  useEffect(() => {
    setPath(pathProp || '');
  }, [pathProp]);

  const handleOpenFileDialog = async () => {
    const result = await rpc.app.openSelectDirectoryDialog({
      title,
      message,
      defaultPath: path || undefined,
    });
    if (result) {
      setPath(result);
      onPathChange(result);
    }
  };

  return (
    // agent-lives fork: the path can be typed or pasted as well as chosen, so a
    // directory can be set without the folder dialog (a path from another tool,
    // or one the dialog cannot reach). The field is a text box with the button
    // in it.
    <div className="flex h-9 w-full items-center gap-2 rounded-md border border-border pr-1 pl-3 focus-within:border-border-primary">
      <input
        type="text"
        aria-label={ariaLabel}
        className="w-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-foreground-passive"
        value={path}
        placeholder={placeholder}
        // A long path is clipped; the whole thing stays available on hover.
        title={path || undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          setPath(event.target.value);
          onPathChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="cursor-pointer text-foreground"
        onClick={handleOpenFileDialog}
      >
        Choose…
      </Button>
    </div>
  );
}
