// QR codes are drawn here in the browser; nothing is sent to an outside service
import qrcode from 'qrcode-generator';

const matrix = (text) => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const size = qr.getModuleCount();
    const cells = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            if (qr.isDark(row, col)) cells.push([col, row]);
        }
    }
    return { size, cells };
};

// Black squares on white, with the clear margin scanners need
export const QrCode = ({ text, label, className = 'w-48' }) => {
    const { size, cells } = matrix(text);
    const box = size + 8;
    return (
        <svg viewBox={`0 0 ${box} ${box}`} role="img" aria-label={label} className={`aspect-square bg-white ${className}`} shapeRendering="crispEdges">
            <path fill="#000" d={cells.map(([x, y]) => `M${x + 4} ${y + 4}h1v1h-1z`).join('')} />
        </svg>
    );
};

// The same code inside a jsPDF document
export const drawQr = (doc, text, x, y, width) => {
    const { size, cells } = matrix(text);
    const step = width / size;
    doc.setFillColor(0, 0, 0);
    cells.forEach(([col, row]) => doc.rect(x + col * step, y + row * step, step, step, 'F'));
};
