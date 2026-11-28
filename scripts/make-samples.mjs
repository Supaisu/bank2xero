// Generates the SYNTHETIC sample statements in /samples.
//
// The output imitates the layout text src/core/layout.ts produces from a real
// PDF (columns aligned with spaces). Names, numbers and balances are invented.
// Run: node scripts/make-samples.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const out = new URL('../samples/', import.meta.url);
mkdirSync(out, { recursive: true });

/** Build one line from [text, column, 'l'|'r'] cells. 'r' means right edge at column. */
function row(...cells) {
  let s = '';
  for (const [text, col, align = 'l'] of cells) {
    if (text === undefined || text === '') continue;
    const start = align === 'r' ? col - text.length : col;
    s = s.padEnd(start, ' ') + text;
  }
  return s.trimEnd();
}
const fmt = (n) => Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (n) => Math.round(n * 100) / 100;

function save(name, lines, expected) {
  writeFileSync(new URL(`${name}.txt`, out), lines.join('\n') + '\n');
  writeFileSync(new URL(`${name}.expected.json`, out), JSON.stringify(expected, null, 2) + '\n');
}

// ---------------------------------------------------------------- Monzo
{
  const opening = 1000;
  const tx = [
    ['01/03/2026', 'Tesco Stores', -23.45],
    ['02/03/2026', 'ACME LTD', 2450, 'Reference: SALARY MAR'],
    ['03/03/2026', 'Landlord Properties Ltd', -1100, 'Reference: RENT MARCH'],
    ['05/03/2026', 'Pret A Manger', -6.8],
    ['08/03/2026', 'Netflix', -10.99],
    ['15/03/2026', 'Octopus Energy', -85, 'Reference: A-7F21C9'],
    ['20/03/2026', 'Amazon', 15.99],
    ['28/03/2026', 'TfL Travel Charge', -3.1],
  ];
  const L = [
    'Monzo Bank Limited',
    'Personal Account statement',
    'Jane Example',
    'Account number: 12345678                 Sort code: 04-00-04',
    '01/03/2026 - 31/03/2026',
    '',
    row(['Date', 0], ['Description', 14], ['(GBP) Amount', 80, 'r'], ['(GBP) Balance', 98, 'r']),
  ];
  let bal = opening;
  for (const [d, desc, amt, ref] of tx) {
    bal = r2(bal + amt);
    L.push(row([d, 0], [desc, 14], [(amt < 0 ? '-' : '') + fmt(amt), 80, 'r'], [fmt(bal), 98, 'r']));
    if (ref) L.push(row([ref, 14]));
  }
  L.push('', 'Monzo Bank Limited is authorised by the Prudential Regulation Authority.', 'Page 1 of 1');
  save('monzo', L, {
    openingBalance: opening,
    closingBalance: bal,
    transactions: tx.map(([d, , a]) => ({ date: d.split('/').reverse().join('-'), amount: a })),
  });
}

// ---------------------------------------------------------------- Starling
{
  const opening = 640.12;
  const tx = [
    ['02/03/2026', 'CARD', 'COSTA COFFEE', -3.95],
    ['02/03/2026', 'FASTER PAYMENT', 'CLIENT CO LTD / INV-1042', 1250],
    ['04/03/2026', 'DIRECT DEBIT', 'BRITISH GAS / 850012345', -62.4],
    ['09/03/2026', 'ONLINE PAYMENT', 'HMRC VAT / 123456789A00101', -480],
    ['12/03/2026', 'CARD', 'AMAZON WEB SERVICES', -18.72],
    ['18/03/2026', 'FASTER PAYMENT', 'BETA LLP / INV-1043', 975.5],
    ['31/03/2026', 'INTEREST', 'INTEREST EARNED', 0.84],
  ];
  const L = [
    'Starling Bank',
    'Business Account Statement',
    'EXAMPLE TRADING LTD',
    'Sort code 60-83-71   Account number 87654321',
    'Statement period 01/03/2026 to 31/03/2026',
    '',
    row(['DATE', 0], ['TYPE', 12], ['TRANSACTION', 30], ['IN', 80, 'r'], ['OUT', 92, 'r'], ['ACCOUNT BALANCE', 110, 'r']),
  ];
  let bal = opening;
  for (const [d, type, desc, amt] of tx) {
    bal = r2(bal + amt);
    L.push(
      row([d, 0], [type, 12], [desc, 30], [amt > 0 ? fmt(amt) : '', 80, 'r'], [amt < 0 ? fmt(amt) : '', 92, 'r'], [fmt(bal), 110, 'r']),
    );
  }
  L.push('', 'Starling Bank Limited is registered in England and Wales (No. 09092149).');
  save('starling', L, {
    openingBalance: opening,
    closingBalance: bal,
    transactions: tx.map(([d, , , a]) => ({ date: d.split('/').reverse().join('-'), amount: a })),
  });
}

// ---------------------------------------------------------------- Barclays
{
  const opening = 1520.4;
  // [day, lines[], amount]  Balance is printed on the last transaction of each day.
  const tx = [
    ['2 Mar', ["Card Payment to Sainsbury's S/Mkts", 'On 01 Mar'], -45.2],
    ['2 Mar', ['Direct Debit to Thames Water', 'Ref: 7781234'], -32.5],
    ['3 Mar', ['Received From Acme Ltd', 'Ref: Salary March'], 2100],
    ['6 Mar', ['Standing Order to J Smith', 'Ref: Rent share'], -400],
    ['6 Mar', ['Card Payment to Uber *Trip', 'On 05 Mar'], -14.6],
    ['11 Mar', ['Bill Payment to Barclaycard', 'Ref: 4929 **** 1234'], -250],
    ['19 Mar', ['Cash Machine Withdrawal at Barclays Islington', 'On 19 Mar'], -60],
    ['24 Mar', ['Transfer from Savings Acct', 'Ref: Top up'], 300],
    ['30 Mar', ['Direct Debit to Vodafone Ltd', 'Ref: 7004118822'], -42],
  ];
  const head = () => [
    row(['Your transactions', 0]),
    row(['Date', 0], ['Description', 8], ['Money out £', 70, 'r'], ['Money in £', 84, 'r'], ['Balance £', 98, 'r']),
  ];
  const L = [
    'Barclays Bank UK PLC',
    'Mr J Example',
    'Current Account   Sort Code 20-00-00   Account No 12345678',
    '1 Mar - 31 Mar 2026',
    '',
    ...head(),
    row(['Start balance', 8], [fmt(opening), 98, 'r']),
  ];
  let bal = opening;
  let prevDay = '';
  tx.forEach(([day, lines, amt], i) => {
    bal = r2(bal + amt);
    const lastOfDay = tx[i + 1]?.[0] !== day;
    L.push(
      row(
        [day === prevDay ? '' : day, 0],
        [lines[0], 8],
        [amt < 0 ? fmt(amt) : '', 70, 'r'],
        [amt > 0 ? fmt(amt) : '', 84, 'r'],
        [lastOfDay ? fmt(bal) : '', 98, 'r'],
      ),
    );
    for (const extra of lines.slice(1)) L.push(row([extra, 8]));
    prevDay = day;
    if (i === 4) {
      // page break
      L.push('', 'Continued', 'Barclays Bank UK PLC. Authorised by the Prudential Regulation Authority.', 'Page 1', '', ...head());
    }
  });
  L.push(row(['End balance', 8], [fmt(bal), 98, 'r']), '', 'Page 2');
  save('barclays', L, {
    openingBalance: opening,
    closingBalance: bal,
    transactions: tx.map(([d, , a]) => ({ date: `2026-03-${d.split(' ')[0].padStart(2, '0')}`, amount: a })),
  });
}

// ---------------------------------------------------------------- HSBC
{
  const opening = 1250;
  // [date, code, lines[], amount]  Amount sits on the LAST line of each item.
  const tx = [
    ['02 Mar 26', 'DD', ['THAMES WATER', '12345678901'], -32.5],
    ['02 Mar 26', 'VIS', ['SAINSBURYS S/MKTS', 'LONDON'], -45.2],
    ['02 Mar 26', 'CR', ['ACME LTD', 'SALARY'], 2100],
    ['04 Mar 26', ')))', ['PRET A MANGER', 'LONDON'], -6.8],
    ['04 Mar 26', 'BP', ['J SMITH', 'RENT SHARE'], -400],
    ['09 Mar 26', 'SO', ['SAVINGS POT', 'MONTHLY'], -200],
    ['16 Mar 26', 'ATM', ['CASH HSBC MAR16', 'ISLINGTON'], -50],
    ['23 Mar 26', 'CR', ['HMRC', 'TAX REFUND'], 312.44],
    ['30 Mar 26', 'DD', ['EE LIMITED', 'Q12345678'], -36],
  ];
  const head = () => [
    row(['Your Statement', 0]),
    row(['Date', 0], ['Payment type and details', 11], ['Paid out', 70, 'r'], ['Paid in', 84, 'r'], ['Balance', 98, 'r']),
  ];
  const L = [
    'HSBC UK Bank plc',
    'Your HSBC Advance details',
    'MR J EXAMPLE',
    'Account Summary',
    'Sortcode 40-11-22   Account Number 11223344',
    '1 March to 31 March 2026',
    '',
    ...head(),
    row(['01 Mar 26', 0], ['BALANCE BROUGHT FORWARD', 11], [fmt(opening), 98, 'r']),
  ];
  let bal = opening;
  let prevDate = '';
  tx.forEach(([date, code, lines, amt], i) => {
    bal = r2(bal + amt);
    const lastOfDay = tx[i + 1]?.[0] !== date;
    lines.forEach((text, j) => {
      const first = j === 0;
      const lastLine = j === lines.length - 1;
      L.push(
        row(
          [first && date !== prevDate ? date : '', 0],
          [first ? code : '', 11],
          [text, 16],
          [lastLine && amt < 0 ? fmt(amt) : '', 70, 'r'],
          [lastLine && amt > 0 ? fmt(amt) : '', 84, 'r'],
          [lastLine && lastOfDay ? fmt(bal) : '', 98, 'r'],
        ),
      );
    });
    prevDate = date;
    if (i === 4) {
      L.push(
        row([date, 0], ['BALANCE CARRIED FORWARD', 11], [fmt(bal), 98, 'r']),
        '',
        'HSBC UK Bank plc. Registered in England and Wales.',
        '',
        ...head(),
        row([date, 0], ['BALANCE BROUGHT FORWARD', 11], [fmt(bal), 98, 'r']),
      );
      prevDate = date;
    }
  });
  L.push(row(['31 Mar 26', 0], ['BALANCE CARRIED FORWARD', 11], [fmt(bal), 98, 'r']));
  save('hsbc', L, {
    openingBalance: opening,
    closingBalance: bal,
    transactions: tx.map(([d, , , a]) => ({ date: `2026-03-${d.slice(0, 2)}`, amount: a })),
  });
}

console.log('samples written');
