export type FolderPicker = {
  pick: () => Promise<string | null>;
};

export type DialogOpen = (options: {
  directory: true;
  multiple: false;
  recursive: true;
}) => Promise<string | string[] | null>;

export function createNoopFolderPicker(): FolderPicker {
  return {
    pick: () => Promise.resolve(null),
  };
}

export function createDialogFolderPicker(open: DialogOpen): FolderPicker {
  return {
    pick: () =>
      open({ directory: true, multiple: false, recursive: true })
        .then((selected) => (typeof selected === "string" ? selected : null))
        .catch(() => null),
  };
}
