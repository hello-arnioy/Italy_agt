"use strict";

// Sample payments and ledger entries end yesterday, so nothing is dated in the future.
function demoPaymentDate(value) {
  return demoDate(value, "2027-02-13");
}

function samplePayments() {
  const depositors = ["Luca Bianchi", "Amina Karim", "Marco Conti", "Sofia Costa", "Nadia Rossi",
    "Omar Rahman", "Maya Ricci", "Elena Moretti", "Sara Ahmed", "Davide Romano"];
  const banks = ["BPER Banca S.p.A (BPER)", "Intesa Sanpaolo (ISP)",
    "Monte dei Paschi di Siena (MPS)", "Poste Italiane / Banco Posta (BP)"];
  const amounts = [79649, 373500, 165835];
  const offices = [
    ["Islam Service Center", "Rome", "rome@example.com"],
    ["Sky Air Travels", "Milan", "milan@example.com"],
    ["Adriatic Travel", "Naples", "naples@example.com"],
  ];
  return Array.from({ length: 32 }, (_, index) => {
    const [agency, office, email] = offices[Math.floor(index / 10) % offices.length];
    const paid = demoPaymentDate(["2026-12-15", "2026-12-15", "2026-11-21", "2027-02-10"][index % 4]);
    const received = demoPaymentDate(index % 10 === 0 ? "2026-12-15" : "2027-02-10");
    const status = index % 10 === 1 ? "Pending" : [4, 5].includes(index % 10) ? "Rejected" : "Approved";
    return {
      agency, office, email,
      reference: "PAY-" + String(index + 1).padStart(4, "0"),
      depositor: depositors[index % depositors.length],
      amount: amounts[index % amounts.length],
      bank: banks[[0, 1, 2, 2, 3, 1, 2, 0, 1, 3][index % 10]],
      paid, received, status,
      uploadedAt: paid + "T10:15:00Z",
      verifiedAt: status === "Pending" ? "" : received + "T16:30:00Z",
    };
  });
}
