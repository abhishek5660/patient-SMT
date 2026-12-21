// On phones a wide table is shown as one card per row. The CSS (index.css, ".rtable") does the layout;
// this only copies each column heading onto its cells, so every value keeps its label.
const label = (table) => {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (!heads.length) return;
    table.querySelectorAll('tbody tr').forEach((row) => {
        let col = 0;
        [...row.children].forEach((cell) => {
            const span = cell.colSpan || 1;
            const text = span > 1 ? '' : heads[col] || '';
            if (cell.dataset.label !== text) cell.dataset.label = text;
            col += span;
        });
    });
};

const run = () => document.querySelectorAll('table.rtable').forEach(label);

export const startStackedTables = () => {
    let queued = false;
    const schedule = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; run(); });
    };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
    schedule();
};
