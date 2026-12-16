// Prints one card on its own: a copy is placed beside the app and only it goes on paper
export const printCard = (node) => {
    if (!node) return;
    document.getElementById('print-root')?.remove();
    const holder = document.createElement('div');
    holder.id = 'print-root';
    holder.appendChild(node.cloneNode(true));
    document.body.appendChild(holder);
    window.addEventListener('afterprint', () => holder.remove(), { once: true });
    window.print();
};
