// Ensure jsPDF is available on window.jspdf for Chrome extension popup context
// This runs after jspdf.umd.min.js loads but may not have set window.jspdf correctly
if (typeof self !== 'undefined' && self.jspdf && !window.jspdf) {
    window.jspdf = self.jspdf;
}
if (typeof globalThis !== 'undefined' && globalThis.jspdf && !window.jspdf) {
    window.jspdf = globalThis.jspdf;
}
