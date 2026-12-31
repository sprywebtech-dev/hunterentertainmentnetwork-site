/** Header menu, popups, author search, entrance animations and the seasonal decorations. */
const all = <T extends Element>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

// ---------- Menu ----------
const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const setMenu = (open: boolean) => toggle?.setAttribute('aria-expanded', String(open));
toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
const wide = matchMedia('(min-width: 1024px)');
const setDrop = (drop: HTMLElement, open: boolean) => {
  drop.classList.toggle('is-open', open);
  drop.querySelector('[data-drop-toggle]')?.setAttribute('aria-expanded', String(open));
};
const drops = all<HTMLElement>('[data-drop]');
drops.forEach((drop) => {
  let hovered = 0;
  drop.addEventListener('pointerenter', (e) => {
    if (!wide.matches || e.pointerType !== 'mouse') return;
    hovered = Date.now();
    drops.forEach((d) => setDrop(d, d === drop));
  });
  drop.addEventListener('pointerleave', (e) => wide.matches && e.pointerType === 'mouse' && setDrop(drop, false));
  drop.addEventListener('focusout', (e) => wide.matches && !drop.contains(e.relatedTarget as Node) && setDrop(drop, false));
  drop.querySelector('[data-drop-toggle]')?.addEventListener('click', () => {
    if (Date.now() - hovered < 300) return; // the hover just opened it
    const open = !drop.classList.contains('is-open');
    drops.forEach((d) => setDrop(d, d === drop && open));
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  drops.forEach((d) => setDrop(d, false));
  setMenu(false);
});
all('#main-menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

// ---------- Popups ----------
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLElement>('[data-popup]');
  const dialog = link && document.getElementById(link.dataset.popup!);
  if (dialog instanceof HTMLDialogElement) {
    e.preventDefault();
    drops.forEach((d) => setDrop(d, false));
    dialog.showModal();
    dialog.querySelector<HTMLElement>('input')?.focus();
  }
});
all<HTMLDialogElement>('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || (e.target as Element).closest('[data-close]')) dialog.close();
  });
});

// ---------- Author search ----------
type Author = { name: string; url: string };
let authors: Promise<Author[]> | undefined;
const loadAuthors = () => (authors ??= fetch('/authors.json').then((r) => r.json()).catch(() => ((authors = undefined), [])));
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
all<HTMLElement>('[data-author-search]').forEach((box) => {
  const input = box.querySelector('input')!;
  const list = box.querySelector('ul')!;
  const show = (open: boolean) => {
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
  };
  input.addEventListener('focus', () => { loadAuthors(); if (list.children.length) show(true); });
  input.addEventListener('input', async () => {
    const query = plain(input.value.trim());
    const found = query.length < 2 ? [] : (await loadAuthors()).filter((a) => plain(a.name).includes(query));
    if (plain(input.value.trim()) !== query) return; // typed on while loading
    list.replaceChildren(
      ...found.map((a) => {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = a.url;
        link.textContent = a.name;
        li.append(link);
        return li;
      }),
    );
    if (!found.length && query.length >= 3) {
      const li = document.createElement('li');
      const span = document.createElement('span');
      span.textContent = 'Author Not Found';
      li.append(span);
      list.append(li);
    }
    show(list.children.length > 0);
  });
  input.addEventListener('keydown', (e) => {
    const links = all<HTMLAnchorElement>('a', list);
    if (e.key === 'Enter') { e.preventDefault(); if (links.length === 1) links[0].click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); links[0]?.focus(); }
  });
  box.addEventListener('focusout', (e) => !box.contains(e.relatedTarget as Node) && show(false));
});

// ---------- Entrance animations ----------
const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (entry.isIntersecting) { entry.target.classList.add('is-in'); seen.unobserve(entry.target); }
}));
all('[data-enter]').forEach((el) => seen.observe(el));

// ---------- Christmas decorations (dates: HOLIDAY in src/data/site.ts) ----------
const { holidayStart, holidayEnd } = document.body.dataset;
const now = new Date();
if (now >= new Date(`${holidayStart}T00:00:00`) && now < new Date(`${holidayEnd}T00:00:00`)) {
  const start = () => import('./holiday.js').then((m) => m.decorate());
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
}
