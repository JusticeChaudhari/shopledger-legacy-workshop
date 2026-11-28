var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function orderFrom(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 1,
    date: '01/01/2022',
    customer: 'Characterization Customer',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('order pricing uses the item HSN slab', function () {
  var totals = pricing.computeTotals([
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ], '');

  assert.deepEqual(totals, {
    subtotal: 100,
    discount: 0,
    taxable: 100,
    tax: 5,
    cgst: 2.5,
    sgst: 2.5,
    total: 105,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 100,
      discount: 0,
      taxable: 100,
      tax: 5,
      net: 105
    }]
  });
});

test('invoice matches the billed HSN GST when an item has no gstRate', function () {
  var order = orderFrom([
    { id: 1, name: 'Rice', sku: 'GRN-001', hsn: '1006', price: 100, qty: 1 }
  ]);

  assert.equal(order.tax, 5);
  assert.equal(order.total, 105);
  assert.deepEqual(invoice.computeInvoiceFigures(order), {
    subtotal: 100,
    discount: 0,
    tax: 5,
    cgst: 2.5,
    sgst: 2.5,
    total: 105,
    rows: [{
      name: 'Rice',
      sku: 'GRN-001',
      hsn: '1006',
      qty: 1,
      price: 100,
      gstPercent: 5,
      line: 100,
      lineTax: 5
    }]
  });
});

test('invoice matches the billed capped coupon discount and GST', function () {
  var order = orderFrom([
    { id: 1, name: 'Rice', hsn: '1006', price: 2000, qty: 1 }
  ], 'SAVE10');

  assert.deepEqual(
    { subtotal: order.subtotal, discount: order.discount, tax: order.tax, total: order.total },
    { subtotal: 2000, discount: 150, tax: 92.5, total: 1942.5 }
  );
  assert.deepEqual(
    invoice.computeInvoiceFigures(order),
    {
      subtotal: 2000,
      discount: 150,
      tax: 92.5,
      cgst: 46.25,
      sgst: 46.25,
      total: 1942.5,
      rows: [{
        name: 'Rice',
        sku: '-',
        hsn: '1006',
        qty: 1,
        price: 2000,
        gstPercent: 5,
        line: 2000,
        lineTax: 92.5
      }]
    }
  );
});

test('GST reconciliation marks matching billed invoice figures as matched', function () {
  var order = orderFrom([
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ]);
  var reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.deepEqual(reconciliation, {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [{
      orderId: 1,
      date: '01/01/2022',
      customer: 'Characterization Customer',
      coupon: '',
      ledgerSubtotal: 100,
      ledgerDiscount: 0,
      ledgerTax: 5,
      ledgerTotal: 105,
      invoiceDiscount: 0,
      invoiceTax: 5,
      invoiceTotal: 105,
      delta: 0,
      matched: true
    }]
  });
});
