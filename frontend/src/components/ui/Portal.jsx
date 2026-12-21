import { createPortal } from 'react-dom';

// Shows a pop-up on top of the whole page. Inside the page, headers, the bottom bar and
// animated sections can cover it or move it; on <body> it always fills the screen.
const Portal = ({ children }) => createPortal(children, document.body);

export default Portal;
