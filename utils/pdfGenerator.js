const { jsPDF } = require("jspdf");
require("jspdf-autotable");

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
    `₹${item.price.toLocaleString("en-IN")}`,
    `₹${(item.quantity * item.price).toLocaleString("en-IN")}`,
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
  doc.text(`Subtotal: ₹${quotation.subtotal.toLocaleString("en-IN")}`, 140, finalY);
  doc.text(`Tax: ₹${quotation.tax.toLocaleString("en-IN")}`, 140, finalY + 6);
  doc.text(`Discount: ₹${quotation.discount.toLocaleString("en-IN")}`, 140, finalY + 12);
  doc.setFont("helvetica", "bold");
  doc.text(`Total: ₹${quotation.total.toLocaleString("en-IN")}`, 140, finalY + 20);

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
  const client = invoice.clientId;
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("INVOICE", pageWidth / 2, 25, { align: "center" });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Invoice #: ${invoice.invoiceNumber}`, 14, 38);
  doc.text(`Date: ${new Date(invoice.createdAt).toLocaleDateString("en-IN")}`, 14, 44);
  doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString("en-IN")}`, 14, 50);
  doc.text(`Status: ${invoice.paymentStatus}`, 14, 56);

  if (invoice.quotationId) {
    doc.text(`Related Quotation: ${invoice.quotationId.quotationNumber}`, 14, 62);
  }

  doc.setFont("helvetica", "bold");
  doc.text("Bill To:", 14, invoice.quotationId ? 72 : 68);
  doc.setFont("helvetica", "normal");
  doc.text(`Name: ${client.name}`, 14, invoice.quotationId ? 80 : 76);
  doc.text(`Company: ${client.companyName}`, 14, invoice.quotationId ? 86 : 82);
  doc.text(`Email: ${client.email}`, 14, invoice.quotationId ? 92 : 88);
  doc.text(`Phone: ${client.phone}`, 14, invoice.quotationId ? 98 : 94);
  if (client.gstNumber) doc.text(`GST: ${client.gstNumber}`, 14, invoice.quotationId ? 104 : 100);

  const tableColumn = ["#", "Service", "Qty", "Price", "Total"];
  const tableRows = invoice.items.map((item, i) => [
    i + 1,
    item.service,
    item.quantity,
    `₹${item.price.toLocaleString("en-IN")}`,
    `₹${(item.quantity * item.price).toLocaleString("en-IN")}`,
  ]);

  const startY = client.gstNumber ? (invoice.quotationId ? 112 : 108) : (invoice.quotationId ? 104 : 100);

  doc.autoTable({
    startY,
    head: [tableColumn],
    body: tableRows,
    theme: "grid",
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold" },
    styles: { fontSize: 9 },
  });

  const finalY = doc.lastAutoTable.finalY + 6;

  doc.setFont("helvetica", "normal");
  if (invoice.subtotal !== undefined) {
    doc.text(`Subtotal: ₹${invoice.subtotal.toLocaleString("en-IN")}`, 140, finalY);
    doc.text(`Tax: ₹${invoice.tax.toLocaleString("en-IN")}`, 140, finalY + 6);
    doc.text(`Discount: ₹${invoice.discount.toLocaleString("en-IN")}`, 140, finalY + 12);
    doc.setFont("helvetica", "bold");
    doc.text(`Total: ₹${invoice.amount.toLocaleString("en-IN")}`, 140, finalY + 20);
  } else {
    doc.setFont("helvetica", "bold");
    doc.text(`Total: ₹${invoice.amount.toLocaleString("en-IN")}`, 140, finalY);
  }

  if (invoice.transactionId) {
    doc.setFont("helvetica", "normal");
    doc.text(`Transaction ID: ${invoice.transactionId}`, 14, finalY + 30);
  }
  if (invoice.paymentDate) {
    doc.setFont("helvetica", "normal");
    doc.text(`Payment Date: ${new Date(invoice.paymentDate).toLocaleDateString("en-IN")}`, 14, finalY + 36);
  }

  const sigY = Math.max(finalY + 50, finalY + 40);
  doc.line(120, sigY, 190, sigY);
  doc.text("Authorized Signature", 130, sigY + 6);

  return Buffer.from(doc.output("arraybuffer"));
};

module.exports = {
  generateQuotationPDF,
  generateInvoicePDF,
};
