import { jsPDF } from 'jspdf';
import type { Booking } from '../types';
import { formatBerthLabel, formatDateReadable, formatDuration } from './format';

function drawQrMatrix(doc: jsPDF, seedText: string, startX: number, startY: number, size: number): void {
  const cells = 15;
  const cell = size / cells;
  doc.setFillColor(255, 255, 255);
  doc.rect(startX - 2, startY - 2, size + 4, size + 4, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(startX - 2, startY - 2, size + 4, size + 4, 'S');

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  doc.setFillColor(11, 31, 58);
  const drawFinder = (cx: number, cy: number) => {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const edge = r === 0 || r === 4 || c === 0 || c === 4;
        const center = r === 2 && c === 2;
        if (edge || center) {
          doc.rect(startX + (cx + c) * cell, startY + (cy + r) * cell, cell, cell, 'F');
        }
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(cells - 5, 0);
  drawFinder(0, cells - 5);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inTL = r < 6 && c < 6;
      const inTR = r < 6 && c >= cells - 6;
      const inBL = r >= cells - 6 && c < 6;
      if (inTL || inTR || inBL) continue;
      hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
      if ((hash >>> 0) % 2 === 0) {
        doc.rect(startX + c * cell, startY + r * cell, cell, cell, 'F');
      }
    }
  }
}

export function downloadBookingPdf(booking: Booking): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner (Navy)
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, pageWidth, 38, 'F');

  // Orange accent strip
  doc.setFillColor(234, 88, 12);
  doc.rect(0, 38, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('RailReserve', 16, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text('Electronic Reservation Ticket (Demo Network)', 16, 26);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`PNR: ${booking.pnr}`, pageWidth - 16, 18, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(253, 186, 116);
  doc.text(`Status: ${booking.status}`, pageWidth - 16, 26, { align: 'right' });

  // Journey Overview Card
  let y = 52;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, pageWidth - 28, 44, 2.5, 2.5, 'FD');

  doc.setTextColor(29, 78, 216);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`${booking.trainNumber}  ·  ${booking.trainName}`, 20, y + 9);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${booking.classLabel} (${booking.classCode})  ·  ${formatDateReadable(booking.journeyDate)}`, 20, y + 15);

  // Source -> Destination row
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(booking.departureTime, 20, y + 28);
  doc.setFontSize(10);
  doc.text(`${booking.sourceCode} — ${booking.sourceName}`, 20, y + 35);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${formatDuration(booking.durationMinutes)}  ·  ${booking.distanceKm} km`, pageWidth / 2, y + 26, {
    align: 'center',
  });
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth / 2 - 22, y + 30, pageWidth / 2 + 22, y + 30);

  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(booking.arrivalTime, pageWidth - 20, y + 28, { align: 'right' });
  doc.setFontSize(10);
  doc.text(`${booking.destinationCode} — ${booking.destinationName}`, pageWidth - 20, y + 35, { align: 'right' });

  // Passenger Manifest Table
  y += 56;
  doc.setTextColor(11, 31, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Passenger Manifest', 14, y);

  y += 5;
  doc.setFillColor(11, 31, 58);
  doc.rect(14, y, pageWidth - 28, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.text('#', 18, y + 6);
  doc.text('Passenger Name', 26, y + 6);
  doc.text('Age / Gender', 92, y + 6);
  doc.text('Coach / Seat', 124, y + 6);
  doc.text('Berth', 154, y + 6);
  doc.text('Fare', pageWidth - 18, y + 6, { align: 'right' });

  y += 9;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);

  booking.passengers.forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y, pageWidth - 28, 9.5, 'F');
    }
    doc.text(String(idx + 1), 18, y + 6.5);
    doc.text(p.fullName.slice(0, 32), 26, y + 6.5);
    doc.text(`${p.age} / ${p.gender}`, 92, y + 6.5);
    doc.setFont('helvetica', 'bold');
    doc.text(p.seatId, 124, y + 6.5);
    doc.setFont('helvetica', 'normal');
    doc.text(formatBerthLabel(p.berthType), 154, y + 6.5);
    doc.text(`INR ${p.fare.toLocaleString('en-IN')}`, pageWidth - 18, y + 6.5, { align: 'right' });
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 9.5, pageWidth - 14, y + 9.5);
    y += 9.5;
  });

  // Fare Summary & QR Section
  y += 12;
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, pageWidth - 72, 42, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 31, 58);
  doc.text('Fare Summary', 20, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Base Ticket Fare', 20, y + 17);
  doc.text(`INR ${booking.baseFareTotal.toLocaleString('en-IN')}`, pageWidth - 64, y + 17, { align: 'right' });

  doc.text('Reservation Fee', 20, y + 23);
  doc.text(`INR ${booking.reservationFee.toLocaleString('en-IN')}`, pageWidth - 64, y + 23, { align: 'right' });

  doc.text('GST (5%)', 20, y + 29);
  doc.text(`INR ${booking.gstAmount.toLocaleString('en-IN')}`, pageWidth - 64, y + 29, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(20, y + 32, pageWidth - 64, y + 32);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 31, 58);
  doc.text('Total Fare Paid', 20, y + 38);
  doc.setTextColor(234, 88, 12);
  doc.text(`INR ${booking.totalFare.toLocaleString('en-IN')}`, pageWidth - 64, y + 38, { align: 'right' });

  // QR matrix verification block
  drawQrMatrix(doc, `${booking.pnr}|${booking.trainNumber}|${booking.journeyDate}|${booking.seatIds.join(',')}`, pageWidth - 50, y + 2, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Ticket Reference Code', pageWidth - 33, y + 41, { align: 'center' });

  if (booking.status === 'CANCELLED') {
    y += 52;
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.roundedRect(14, y, pageWidth - 28, 14, 2, 2, 'FD');
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Booking Cancelled — Estimated Refund: INR ${(booking.refundAmount || 0).toLocaleString('en-IN')}`,
      20,
      y + 8.5
    );
  }

  // Footer Notice
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 266, pageWidth - 14, 266);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'RailReserve Demo Reservation Ticket. Schedules, fares, and PNR records belong to the RailReserve sample network',
    14,
    272
  );
  doc.text(
    'and do not represent an official IRCTC ticket or real rail authority booking.',
    14,
    276.5
  );
  doc.text(`Issued on ${new Date(booking.createdAt).toLocaleString('en-IN')}`, pageWidth - 14, 272, { align: 'right' });

  doc.save(`RailReserve-Ticket-${booking.pnr}.pdf`);
}
