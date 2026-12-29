// The list of permissions inside the sample of the app (openspec
// `visual-permissions`). The sample sends nothing to the server, so its own
// permissions screen gets the list from the page of the person, which read it
// from the server and sends it with the access of the person. Opened on its
// own, the sample has an empty list.

let catalog: object | null = null;

export function setSampleCatalog(next: object | null): void {
  catalog = next;
}

/** The list as the server gave it to the page, or an empty one. */
export function sampleCatalog(): object {
  return catalog ?? { sections: [], permissions: [], preset: [] };
}
