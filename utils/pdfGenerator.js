const { jsPDF } = require("jspdf");
require("jspdf-autotable");

const COMPANY = {
  name: "Briskode Technology Pvt. Ltd.",
  address: "Plot No-222, District Center,\nBhubaneswar, Odisha",
  gstin: "21AABCU9603R1Z1",
  state: "Odisha",
  stateCode: "21",
  contact: "+91 1234567890",
  bank: {
    holder: "Briskode Technology Pvt. Ltd.",
    bank: "HDFC Bank",
    account: "50200012345678",
    branch: "Bhubaneswar Main Branch",
    ifsc: "HDFC0001234",
  },
};

function numberToWords(num) {
  if (num === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const convert = (n) => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convert(n % 100) : "");
    if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
    if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
    return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
  };
  return convert(Math.floor(num));
}

function drawBorder(doc, x, y, w, h) {
  doc.setDrawColor(0);
  doc.setLineWidth(0.5);
  doc.rect(x, y, w, h);
}

const generateQuotationPDF = (quotation) => {
  const client = quotation.clientId;
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("QUOTATION", pageWidth / 2, 25, { align: "center" });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Quotation #: ${quotation.quotationNumber}`, 14, 38);
  doc.text(`Date: ${new Date(quotation.createdAt).toLocaleDateString("en-IN")}`, 14, 44);
  doc.text(`Valid Till: ${new Date(quotation.validTill).toLocaleDateString("en-IN")}`, 14, 50);

  doc.setFont("helvetica", "bold");
  doc.text("Bill To:", 14, 62);
  doc.setFont("helvetica", "normal");
  doc.text(`Name: ${client.name}`, 14, 70);
  doc.text(`Company: ${client.companyName}`, 14, 76);
  doc.text(`Email: ${client.email}`, 14, 82);
  doc.text(`Phone: ${client.phone}`, 14, 88);
  if (client.address) doc.text(`Address: ${client.address}`, 14, 94);
  if (client.gstNumber) doc.text(`GST: ${client.gstNumber}`, 14, 100);

  const tableColumn = ["#", "Service", "Qty", "Price", "Total"];
  const tableRows = quotation.items.map((item, i) => [
    i + 1,
    item.service,
    item.quantity,
    `\u20B9${item.price.toLocaleString("en-IN")}`,
    `\u20B9${(item.quantity * item.price).toLocaleString("en-IN")}`,
  ]);

  doc.autoTable({
    startY: client.gstNumber ? 108 : 104,
    head: [tableColumn],
    body: tableRows,
    theme: "grid",
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
    styles: { fontSize: 9 },
  });

  const finalY = doc.lastAutoTable.finalY + 6;

  doc.setFont("helvetica", "normal");
  doc.text(`Subtotal: \u20B9${quotation.subtotal.toLocaleString("en-IN")}`, 140, finalY);
  doc.text(`Tax: \u20B9${quotation.tax.toLocaleString("en-IN")}`, 140, finalY + 6);
  doc.text(`Discount: \u20B9${quotation.discount.toLocaleString("en-IN")}`, 140, finalY + 12);
  doc.setFont("helvetica", "bold");
  doc.text(`Total: \u20B9${quotation.total.toLocaleString("en-IN")}`, 140, finalY + 20);

  if (quotation.notes) {
    const notesY = finalY + 30;
    doc.setFont("helvetica", "bold");
    doc.text("Notes:", 14, notesY);
    doc.setFont("helvetica", "normal");
    doc.text(quotation.notes, 14, notesY + 6);
  }

  const termsY = finalY + 30 + (quotation.notes ? 12 : 0);
  doc.setFont("helvetica", "bold");
  doc.text("Terms & Conditions:", 14, termsY);
  doc.setFont("helvetica", "normal");
  doc.text("1. This quotation is valid until the specified date.", 14, termsY + 6);
  doc.text("2. Payment terms: Net 30 days from invoice date.", 14, termsY + 12);
  doc.text("3. All prices are in INR and include applicable taxes.", 14, termsY + 18);

  const sigY = Math.max(finalY + 60, termsY + 30);
  doc.line(120, sigY, 190, sigY);
  doc.text("Authorized Signature", 130, sigY + 6);

  return Buffer.from(doc.output("arraybuffer"));
};

const generateInvoicePDF = (invoice) => {
  const client = invoice.clientId || {};
  const items = invoice.items || [];
  const subtotal = invoice.subtotal !== undefined ? invoice.subtotal : items.reduce((s, i) => s + (i.quantity || 0) * (i.price || 0), 0);
  const tax = invoice.tax !== undefined ? invoice.tax : Math.round(subtotal * 0.18);
  const discount = invoice.discount || 0;
  const grandTotal = subtotal + tax - discount;

  const invoiceDate = invoice.createdAt ? new Date(invoice.createdAt).toLocaleDateString("en-IN") : new Date().toLocaleDateString("en-IN");
  const dueDate = invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString("en-IN") : "";

  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentW = pw - margin * 2;

  let y = margin;

  // Outer border
  doc.setDrawColor(0);
  doc.setLineWidth(1);
  doc.rect(margin, y, contentW, ph - margin * 2);

  // Title
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("TAX INVOICE", pw / 2, y + 10, { align: "center" });

  // Divider under title
  doc.setLineWidth(0.5);
  doc.line(margin, y + 13, pw - margin, y + 13);

  // ─── Header Row: Left (Company) + Right (Invoice Meta) ───
  const headerY = y + 13;
  const colMid = pw / 2;
  const rowH = 58;

  // Left column border
  doc.setLineWidth(0.5);
  doc.line(colMid, headerY, colMid, headerY + rowH);

  // Right column - small table cells
  const metaData = [
    ["Invoice No.", invoice.invoiceNumber || ""],
    ["Invoice Date", invoiceDate],
    ["Delivery Note", ""],
    ["Mode/Terms of Payment", ""],
    ["Reference No. & Date", ""],
    ["Buyer's Order No.", ""],
    ["Dispatch Doc No.", ""],
    ["Destination", client.address || ""],
    ["Terms of Delivery", ""],
  ];
  const cellH = rowH / metaData.length;
  metaData.forEach(([label, value], i) => {
    const cy = headerY + i * cellH;
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    // horizontal lines
    doc.line(colMid, cy + cellH, pw - margin, cy + cellH);
    // vertical separator
    doc.line(colMid + (pw - margin - colMid) * 0.35, cy, colMid + (pw - margin - colMid) * 0.35, cy + cellH);
    doc.setFontSize(6);
    doc.setFont("helvetica", "bold");
    doc.text(label, colMid + 1, cy + cellH - 1.5);
    doc.setFont("helvetica", "normal");
    doc.text(value, colMid + (pw - margin - colMid) * 0.35 + 1, cy + cellH - 1.5);
  });

  // Company info (left side)
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.name, margin + 2, headerY + 5);
  doc.setFont("helvetica", "normal");
  const addrLines = COMPANY.address.split("\n");
  addrLines.forEach((line, i) => {
    doc.text(line, margin + 2, headerY + 10 + i * 4);
  });
  doc.setFont("helvetica", "bold");
  doc.text(`GSTIN/UIN:`, margin + 2, headerY + 20);
  doc.setFont("helvetica", "normal");
  doc.text(COMPANY.gstin, margin + 18, headerY + 20);
  doc.setFont("helvetica", "bold");
  doc.text(`State:`, margin + 2, headerY + 25);
  doc.setFont("helvetica", "normal");
  doc.text(COMPANY.state, margin + 12, headerY + 25);
  doc.setFont("helvetica", "bold");
  doc.text(`Contact:`, margin + 2, headerY + 30);
  doc.setFont("helvetica", "normal");
  doc.text(COMPANY.contact, margin + 14, headerY + 30);

  y = headerY + rowH;
  doc.setLineWidth(0.5);
  doc.line(margin, y, pw - margin, y);

  // ─── Consignee / Buyer ───
  const custH = 18;
  doc.line(colMid, y, colMid, y + custH);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("Consignee (Ship To)", margin + 2, y + 4);
  doc.setFont("helvetica", "bold");
  doc.text((client.companyName || "").toUpperCase(), margin + 2, y + 9);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(`GSTIN/UIN: ${client.gstNumber || ""}`, margin + 2, y + 14);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("Buyer (Bill To)", colMid + 2, y + 4);
  doc.setFont("helvetica", "bold");
  doc.text((client.companyName || "").toUpperCase(), colMid + 2, y + 9);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(client.address || "", colMid + 2, y + 14);

  y += custH;
  doc.line(margin, y, pw - margin, y);

  // ─── Items Table ───
  const tableColumns = ["Sl No", "Description of Item", "HSN/SAC", "Quantity", "Rate", "Per", "Amount"];
  const tableBody = items.map((item, i) => [
    i + 1,
    item.service + (item.description ? ` - ${item.description}` : ""),
    item.hsnSac || "\u2014",
    item.quantity,
    `\u20B9${item.price.toLocaleString("en-IN")}`,
    item.per || "Nos",
    `\u20B9${(item.quantity * item.price).toLocaleString("en-IN")}`,
  ]);

  // Add empty rows to fill space if less than 5 items
  const minRows = 5;
  for (let i = items.length; i < minRows; i++) {
    tableBody.push(["", "", "", "", "", "", ""]);
  }

  doc.autoTable({
    startY: y + 0.5,
    head: [tableColumns],
    body: tableBody,
    theme: "grid",
    headStyles: { fillColor: [240, 240, 240], textColor: 0, fontStyle: "bold", fontSize: 7, halign: "center" },
    styles: { fontSize: 7, cellPadding: 0.8, lineColor: 0, lineWidth: 0.3 },
    columnStyles: {
      0: { halign: "center" },
      2: { halign: "center" },
      3: { halign: "center" },
      4: { halign: "right" },
      5: { halign: "center" },
      6: { halign: "right" },
    },
    margin: { left: margin, right: margin },
  });

  y = doc.lastAutoTable.finalY;

  // ─── Bottom Section: Left (Amount in Words + Declaration) / Right (Tax Summary) ───
  doc.setLineWidth(0.5);
  doc.line(margin, y, pw - margin, y);

  const bottomH = 45;
  doc.line(colMid, y, colMid, y + bottomH);

  // Left side
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("Amount in Words", margin + 2, y + 4);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(`INR ${numberToWords(grandTotal)} Only`, margin + 2, y + 9);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("Declaration", margin + 2, y + 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.text("We declare that this invoice shows the actual price of the", margin + 2, y + 21);
  doc.text("goods/services described and that all particulars are true", margin + 2, y + 25);
  doc.text("and correct.", margin + 2, y + 29);

  // Right side - tax summary
  const taxLines = [
    { label: "Taxable Amount", value: `\u20B9${subtotal.toLocaleString("en-IN")}` },
    { label: "GST 18%", value: `\u20B9${tax.toLocaleString("en-IN")}` },
  ];
  if (discount > 0) {
    taxLines.push({ label: "Discount", value: `-\u20B9${discount.toLocaleString("en-IN")}` });
  }

  let ty = y + 4;
  doc.setFontSize(7);
  taxLines.forEach((line) => {
    doc.setFont("helvetica", "normal");
    doc.text(line.label, colMid + 2, ty);
    doc.setFont("helvetica", "bold");
    doc.text(line.value, pw - margin - 2, ty, { align: "right" });
    ty += 5;
  });

  doc.setDrawColor(0);
  doc.setLineWidth(0.5);
  doc.line(colMid + 2, ty + 0.5, pw - margin - 2, ty + 0.5);
  ty += 3;
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("Grand Total", colMid + 2, ty);
  doc.text(`\u20B9${grandTotal.toLocaleString("en-IN")}`, pw - margin - 2, ty, { align: "right" });

  y += bottomH;
  doc.line(margin, y, pw - margin, y);

  // ─── Bank Details / Signature ───
  const footerH = 24;
  doc.line(colMid, y, colMid, y + footerH);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("Bank Details", margin + 2, y + 4);

  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  const bankLines = [
    `Account Holder : ${COMPANY.bank.holder}`,
    `Bank Name      : ${COMPANY.bank.bank}`,
    `Account No.    : ${COMPANY.bank.account}`,
    `Branch & IFSC  : ${COMPANY.bank.branch} | ${COMPANY.bank.ifsc}`,
  ];
  bankLines.forEach((line, i) => {
    doc.text(line, margin + 2, y + 9 + i * 4);
  });

  // Signature
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text(`for ${COMPANY.name}`, colMid + 2, y + 6, { align: "right" });
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.text("Authorized Signatory", colMid + 2, y + footerH - 3, { align: "right" });

  return Buffer.from(doc.output("arraybuffer"));
};

module.exports = {
  generateQuotationPDF,
  generateInvoicePDF,
};
