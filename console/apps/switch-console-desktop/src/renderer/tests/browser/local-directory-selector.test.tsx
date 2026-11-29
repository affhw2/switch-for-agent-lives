/**
 * agent-lives fork: the local Directory field takes a typed or pasted path as
 * well as one chosen with the folder dialog, and a new path from the parent
 * replaces what it shows.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const openSelectDirectoryDialog = vi.hoisted(() => vi.fn());

vi.hoisted(() => {
  window.electronAPI ??= {
    invoke: () => Promise.resolve(undefined),
    eventOn: () => () => {},
    eventSend: () => {},
  } as unknown as typeof window.electronAPI;
});

vi.mock('@renderer/lib/ipc', () => ({
  rpc: { app: { openSelectDirectoryDialog } },
}));

import { LocalDirectorySelector } from '@renderer/features/locations/components/add-agent-modal/local-directory-selector';

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  container = null;
  root = null;
  openSelectDirectoryDialog.mockReset();
});

async function render(path: string | undefined, onPathChange: (path: string) => void) {
  container ??= document.createElement('div');
  document.body.appendChild(container);
  root ??= createRoot(container);
  await act(async () =>
    root!.render(
      <LocalDirectorySelector
        title="Choose the agent's working directory"
        message="The agent runs its sessions here."
        path={path}
        onPathChange={onPathChange}
        placeholder="Where the agent runs"
      />
    )
  );
  return container;
}

function textBox(el: HTMLElement): HTMLInputElement {
  const input = el.querySelector<HTMLInputElement>('input[aria-label="Directory"]');
  if (!input) throw new Error('no Directory text box');
  return input;
}

/** Types into a React-controlled input the way the browser would. */
async function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('LocalDirectorySelector', () => {
  it('is a text box showing the current path, with the placeholder when empty', async () => {
    const el = await render('C:\\vaults\\one', () => {});
    expect(textBox(el).value).toBe('C:\\vaults\\one');
    expect(textBox(el).readOnly).toBe(false);

    await render('', () => {});
    expect(textBox(el).value).toBe('');
    expect(textBox(el).placeholder).toBe('Where the agent runs');
  });

  it('passes a typed path to the parent', async () => {
    const onPathChange = vi.fn();
    const el = await render('', onPathChange);
    await type(textBox(el), 'D:\\Incarnations\\frozen-vault');
    expect(onPathChange).toHaveBeenLastCalledWith('D:\\Incarnations\\frozen-vault');
    expect(textBox(el).value).toBe('D:\\Incarnations\\frozen-vault');
  });

  it('still takes a path from Choose…', async () => {
    openSelectDirectoryDialog.mockResolvedValue('C:\\picked');
    const onPathChange = vi.fn();
    const el = await render('C:\\old', onPathChange);
    const choose = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Choose…')!;
    await act(async () => choose.click());
    expect(openSelectDirectoryDialog).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: 'C:\\old' })
    );
    expect(onPathChange).toHaveBeenCalledWith('C:\\picked');
    expect(textBox(el).value).toBe('C:\\picked');
  });

  it('leaves the path alone when the dialog is cancelled', async () => {
    openSelectDirectoryDialog.mockResolvedValue(null);
    const onPathChange = vi.fn();
    const el = await render('C:\\old', onPathChange);
    const choose = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Choose…')!;
    await act(async () => choose.click());
    expect(onPathChange).not.toHaveBeenCalled();
    expect(textBox(el).value).toBe('C:\\old');
  });

  it('shows a new path from the parent', async () => {
    const el = await render('C:\\a', () => {});
    await render('C:\\b', () => {});
    expect(textBox(el).value).toBe('C:\\b');
  });
});
