import { DOCS } from './doctypes.mjs';
import { curSelect } from './layout.mjs';
export function docForm(type) {
  const d = DOCS[type], n = d.title.toLowerCase(), a = /^[aeiou]/.test(n) ? 'an' : 'a';
  return `<div data-doc="${type}" class="wide inv"><div class="surface">
<form autocomplete="off">
<div class="fields">
<div><label for="from">From</label><textarea id="from" name="from" rows="4" placeholder="Your name, address, email, tax number"></textarea></div>
<div><label for="to">${d.to}</label><textarea id="to" name="to" rows="4" placeholder="Client name and address"></textarea></div>
</div>
<div class="fields" style="margin-top:16px">
<div><label for="number">${d.title} number</label><input id="number" name="number" value="${d.number}"></div>
<div><label for="issued">${d.date}</label><input type="date" id="issued" name="issued" data-day="0"></div>
${d.end ? `<div><label for="due">${d.end}</label><input type="date" id="due" name="due" data-day="${d.endDays}"></div>` : `<div><label for="method">Paid by</label><select id="method" name="method">${['Bank transfer', 'Card', 'PayPal', 'UPI', 'Cash', 'Cheque', 'Other'].map(x => `<option>${x}</option>`).join('')}</select></div><div><label for="ref">For invoice</label><input id="ref" name="ref" placeholder="Invoice number"></div>`}
${curSelect()}
<div><label for="logo">Logo</label><input type="file" id="logo" accept="image/png,image/jpeg,image/webp"></div>
</div>
<h2 style="margin:28px 0 8px">Items</h2>
<div class="scroll"><table class="grid items"><thead><tr><th>Description</th><th>Quantity</th><th>Price</th><th></th></tr></thead><tbody></tbody></table></div>
<div class="btns" style="margin-top:8px"><button type="button" data-act="add">Add item</button></div>
<div class="fields" style="margin-top:20px">
<div><label for="taxType">Tax</label><select id="taxType" name="taxType"><option value="">None</option><option>VAT</option><option>GST</option><option value="split">CGST + SGST (India)</option><option>IGST</option><option>Sales tax</option></select></div>
<div><label for="taxRate">Tax rate</label><div class="affix"><input type="number" inputmode="decimal" id="taxRate" name="taxRate" value="20" min="0" max="100" step="any"><span>%</span></div></div>
<div><label for="discount">Discount</label><div class="affix"><input type="number" inputmode="decimal" id="discount" name="discount" value="0" min="0" max="100" step="any"><span>%</span></div></div>
${type === 'estimate' ? '<label class="check"><input type="checkbox" name="sign" checked> Add a signature line</label>' : ''}
<label class="check"><input type="checkbox" name="badge" checked> Show “Made with GigSums”</label>
</div>
<div style="margin-top:16px"><label for="notes">${d.notes}</label><textarea id="notes" name="notes" rows="3" placeholder="${d.hint}"></textarea></div>
</form>
<div class="btns"><button type="button" class="pri" data-act="print">Save as PDF</button>${d.next ? `<button type="button" data-act="convert">${d.nextLabel}</button>` : ''}<button type="button" data-act="next">Next ${n}</button><button type="button" data-act="clear">Clear everything</button></div></div>
<article class="paper printable" aria-label="Preview of ${a} ${n}"></article>
</div>`;
}
