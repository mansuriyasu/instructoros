import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, isValid } from 'date-fns';
import { formatCurrency } from './utils';
import type { StudentRecord } from './student-record';
import type { Student } from './types';

export type RecordBranding = {
  businessName: string;
  logoDataUrl?: string;
  phone?: string;
  email?: string;
  website?: string;
};

type Rgb = [number, number, number];
const INK: Rgb = [17, 24, 39];
const MUTED: Rgb = [107, 114, 128];
const BORDER: Rgb = [229, 231, 235];
const SOFT: Rgb = [249, 250, 251];
const ACCENT: Rgb = [201, 168, 76];
const NAVY: Rgb = [13, 27, 42];

const STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  booked: 'Booked',
  'on-hold': 'On hold',
  deactivated: 'Deactivated',
};

const dateText = (value: Date | string | undefined, pattern = 'MMM d, yyyy') => {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  return isValid(date) ? format(date, pattern) : '-';
};

/** Dates stored as YYYYMMDD (birthdate, licence expiry). */
const compactDateText = (value?: string) => {
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value || '');
  return match ? dateText(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : value || '-';
};

const contactText = (contact?: { name: string; phone: string; relationship: string }) =>
  contact?.name ? [contact.name, contact.relationship && `(${contact.relationship})`, contact.phone].filter(Boolean).join(' ') : '';

export function studentRecordFileName(student: Pick<Student, 'name'>, now = new Date()) {
  const safe = (student.name || 'student').trim().replace(/[^\w-]+/g, '_').replace(/_+/g, '_');
  return `student-record-${safe}-${format(now, 'yyyy-MM-dd')}.pdf`;
}

function roadTestSummary(record: StudentRecord): string {
  const { examsPassed, examsFailed } = record.totals;
  const booked = record.exams.filter(exam => exam.result === 'Upcoming').length;
  const parts: string[] = [];
  if (examsPassed) parts.push(`${examsPassed} passed`);
  if (examsFailed) parts.push(`${examsFailed} failed`);
  if (booked) parts.push(`${booked} booked`);
  return parts.join(' / ') || (record.exams.length ? `${record.exams.length} on record` : '-');
}

export function createStudentRecordPdf(
  student: Student,
  record: StudentRecord,
  branding: RecordBranding,
  now = new Date()
): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  doc.setProperties({
    title: `Student record - ${student.name}`,
    subject: 'Student record',
    author: branding.businessName,
  });

  // Header: the business's own logo, or its name in type.
  let logoDrawn = false;
  if (branding.logoDataUrl) {
    try {
      const { width, height } = doc.getImageProperties(branding.logoDataUrl);
      const scale = Math.min(64 / width, 18 / height);
      doc.addImage(branding.logoDataUrl, margin, 10, width * scale, height * scale);
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(branding.businessName, 100)[0], margin, 20);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...INK);
  doc.text('Student Record', pageWidth - margin, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(`Generated ${dateText(now, "MMM d, yyyy 'at' h:mm a")}`, pageWidth - margin, 23, { align: 'right' });
  doc.setFillColor(...ACCENT);
  doc.rect(margin, 32, contentWidth, 0.8, 'F');

  // Student name and status.
  let y = 43;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...INK);
  const nameLines = doc.splitTextToSize(student.name || 'Student', contentWidth - 40);
  doc.text(nameLines, margin, y);
  const statusLabel = STATUS_LABELS[student.status] || student.status || 'Active';
  doc.setFontSize(8);
  const pillWidth = doc.getTextWidth(statusLabel.toUpperCase()) + 8;
  doc.setFillColor(...NAVY);
  doc.roundedRect(pageWidth - margin - pillWidth, y - 5, pillWidth, 7, 3.5, 3.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(statusLabel.toUpperCase(), pageWidth - margin - pillWidth / 2, y - 0.3, { align: 'center' });
  y += nameLines.length * 7 + 2;

  // Details as a two-column key/value table.
  const details: Array<[string, string]> = [
    ['Phone', student.mobileNumber || '-'],
    ['Email', student.email || '-'],
    ['Address', student.address || '-'],
    ['Licence number', student.licenseNumber || '-'],
    ['Licence class', student.licenseType || '-'],
    ['Licence expiry', compactDateText(student.licenseExpiry)],
    ['Date of birth', compactDateText(student.birthdate)],
    ['Registered', dateText(student.registrationDate)],
  ];
  if (student.roadTest?.date) {
    details.push(['Road test (on profile)', [student.roadTest.testType, student.roadTest.date, student.roadTest.time, student.roadTest.location].filter(Boolean).join(' · ')]);
  }
  if (contactText(student.emergencyContact)) details.push(['Emergency contact', contactText(student.emergencyContact)]);
  if (contactText(student.guardianContact)) details.push(['Parent / guardian', contactText(student.guardianContact)]);
  const tags = (student.tags || []).filter(tag => tag && typeof tag === 'string');
  if (tags.length) details.push(['Tags', tags.join(', ')]);
  if (student.comments?.trim()) details.push(['Notes', student.comments.trim()]);

  autoTable(doc, {
    startY: y,
    body: details,
    theme: 'plain',
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: { top: 1.6, bottom: 1.6, left: 0, right: 3 }, textColor: INK, overflow: 'linebreak' },
    columnStyles: { 0: { cellWidth: 42, textColor: MUTED, fontStyle: 'bold' } },
  });
  y = ((doc as any).lastAutoTable?.finalY || y) + 6;

  // Summary tiles.
  const { totals } = record;
  const tiles: Array<[string, string]> = [
    ['Lessons taken', String(totals.taken)],
    ['Upcoming', String(totals.upcoming)],
    ['No-shows', String(totals.noShow)],
    ['Road tests', roadTestSummary(record)],
    ['Balance owing', formatCurrency(totals.outstanding)],
  ];
  const gap = 3;
  const tileWidth = (contentWidth - gap * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([label, value], index) => {
    const x = margin + index * (tileWidth + gap);
    doc.setFillColor(...SOFT);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(x, y, tileWidth, 17, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x + 3, y + 5.5);
    doc.setFontSize(value.length > 12 ? 8.5 : 12);
    doc.setTextColor(...(label === 'Balance owing' && totals.outstanding > 0 ? [220, 38, 38] as Rgb : INK));
    doc.text(doc.splitTextToSize(value, tileWidth - 6)[0], x + 3, y + 13);
  });
  y += 24;

  const section = (title: string, head: string[], body: string[][], empty: string, columnStyles: Record<number, object> = {}) => {
    if (y > pageHeight - 40) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...INK);
    doc.text(title, margin, y);
    y += 2.5;
    if (body.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(empty, margin, y + 5);
      y += 13;
      return;
    }
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      margin: { left: margin, right: margin, top: 18, bottom: 18 },
      styles: { fontSize: 8.5, cellPadding: 1.8, textColor: INK, lineColor: BORDER, lineWidth: 0.1, overflow: 'linebreak' },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      alternateRowStyles: { fillColor: SOFT },
      columnStyles,
    });
    y = ((doc as any).lastAutoTable?.finalY || y) + 9;
  };

  section(
    `Lessons and bookings (${record.lessons.length})`,
    ['Date', 'Time', 'Service', 'Status', 'Payment'],
    record.lessons.map(lesson => [
      dateText(lesson.start, 'EEE, MMM d, yyyy'),
      `${dateText(lesson.start, 'h:mm a')} - ${dateText(lesson.end, 'h:mm a')}`,
      lesson.services,
      lesson.status,
      lesson.payment,
    ]),
    'No lessons booked yet.',
    { 0: { cellWidth: 34 }, 1: { cellWidth: 32 }, 3: { cellWidth: 20 }, 4: { cellWidth: 26 } }
  );

  section(
    `Road tests (${record.exams.length})`,
    ['Date and time', 'Centre', 'Result'],
    record.exams.map(exam => [dateText(exam.examTime, 'EEE, MMM d, yyyy h:mm a'), exam.centre, exam.result]),
    'No road tests booked.',
    { 0: { cellWidth: 52 }, 2: { cellWidth: 36 } }
  );

  section(
    `Payments (${record.payments.length})`,
    ['Date', 'Items', 'Total', 'Paid', 'Due', 'Method'],
    record.payments.map(payment => [
      dateText(payment.date),
      payment.items,
      formatCurrency(payment.total),
      formatCurrency(payment.paid),
      payment.due > 0 ? formatCurrency(payment.due) : '-',
      payment.method,
    ]),
    'No payments recorded.',
    { 0: { cellWidth: 26 }, 2: { cellWidth: 20, halign: 'right' }, 3: { cellWidth: 20, halign: 'right' }, 4: { cellWidth: 20, halign: 'right' }, 5: { cellWidth: 22 } }
  );
  if (record.payments.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    const moneyLine = [
      `Billed ${formatCurrency(totals.billed)}`,
      `Collected ${formatCurrency(totals.collected)}`,
      `Outstanding ${formatCurrency(totals.outstanding)}`,
      totals.advanceCredit > 0 ? `Advance credit ${formatCurrency(totals.advanceCredit)}` : '',
    ].filter(Boolean).join('   |   ');
    doc.text(moneyLine, pageWidth - margin, y - 5, { align: 'right' });
    y += 3;
  }

  section(
    `Mock test evaluations (${record.evaluations.length})`,
    ['Date', 'Test', 'Result', 'Faults'],
    record.evaluations.map(evaluation => [dateText(evaluation.date), evaluation.testType, evaluation.result, evaluation.faults]),
    'No evaluations recorded.',
    { 0: { cellWidth: 30 }, 1: { cellWidth: 18 } }
  );

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  const contact = [branding.phone, branding.email, branding.website].filter(Boolean).join('  ·  ');
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text([branding.businessName, contact].filter(Boolean).join('  ·  '), margin, pageHeight - 8);
    doc.text('Confidential: contains personal information', margin, pageHeight - 4.5);
    doc.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  return doc;
}
