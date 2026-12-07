import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeProductNameMatch,
  runReconciliation,
  exportUpdatedCatalogueCSV,
} from './reconciliationEngine';
import { parseCSV } from './csvParser';

const cataloguePath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Product_Details_XL_12fb588e.csv'
);
const farmerPath = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Farmer_Extract_XL_3a92975d.csv'
);

const catalogueCSV = fs.readFileSync(cataloguePath, 'utf8');
const farmerCSV = fs.readFileSync(farmerPath, 'utf8');

test('Intelligent name matching handles spelling, wording, synonyms, and sequence variations', () => {
  // Sequence variation
  const seqMatch = computeProductNameMatch('Capsicum Yellow', 'Yellow Capsicum - Natural ');
  assert.ok(seqMatch.score >= 0.9, `Expected high score for reversed sequence, got ${seqMatch.score}`);

  // Bilingual / botanical synonym variation
  const synMatch = computeProductNameMatch('Spinach', 'Palak / Spinach - Natural');
  assert.ok(synMatch.score >= 0.9, `Expected high score for Spinach -> Palak/Spinach, got ${synMatch.score}`);

  // Wording variation with qualifiers
  const wordingMatch = computeProductNameMatch('Raw Banana', 'Raw Banana (For Curry) - Natural');
  assert.ok(wordingMatch.score >= 0.95, `Expected high score for Raw Banana, got ${wordingMatch.score}`);

  // Typo tolerance
  const typoMatch = computeProductNameMatch('Yelow Capscum', 'Yellow Capsicum - Natural ');
  assert.ok(typoMatch.score >= 0.8, `Expected fuzzy match for typo, got ${typoMatch.score}`);

  // False positive protection: Cauliflower should NOT match Banana Flower or Safflower Oil
  const falseFlower = computeProductNameMatch('Cauliflower, 1 pc', 'Banana Flower');
  assert.ok(falseFlower.score < 0.4, `Expected low score for Cauliflower vs Banana Flower, got ${falseFlower.score}`);

  // False positive protection: Beetroot Ooty should NOT match Kanji Traditional Drink (Beetroot)
  const falseDrink = computeProductNameMatch(
    'Beetroot Ooty',
    'Kanji Traditional Drink (Beetroot) - Natural (25 rs refund on glass jar return)'
  );
  assert.equal(falseDrink.isProcessedMismatch, true);
  assert.ok(falseDrink.score < 0.4);
});

test('Reconciliation on attached datasets accurately classifies matched, ambiguous, and unmatched products', () => {
  const result = runReconciliation(catalogueCSV, farmerCSV, {
    stockMode: 'delivered_quantity',
  });

  assert.equal(result.summary.totalCatalogueRows, 814);
  assert.equal(result.summary.totalFarmerRows, 9);

  // Expect 4 matched (Palak, Yellow Capsicum, Raw Banana, Papaya)
  assert.equal(result.matchedItems.length, 4);
  const matchedNames = result.matchedItems.map((i) => i.farmerRow.productName);
  assert.deepEqual(matchedNames, ['Palak', 'Yellow Capsicum', 'Raw Banana', 'Papaya']);

  // Expect 1 ambiguous (Rose Apple: 250g pack size at Rs 45/50 vs catalogue 500g @ Rs 145/150 and 1kg @ Rs 279/300)
  assert.equal(result.ambiguousItems.length, 1);
  assert.equal(result.ambiguousItems[0].farmerRow.productName, 'Rose Apple');
  assert.equal(result.ambiguousItems[0].hasMultiVariantParent, true);

  // Expect 4 unmatched (Cauliflower, 1 pc; Lettuce Green; Mint Leaves; Beetroot Ooty)
  assert.equal(result.unmatchedItems.length, 4);
  const unmatchedNames = result.unmatchedItems.map((i) => i.farmerRow.productName);
  assert.deepEqual(unmatchedNames, [
    'Cauliflower, 1 pc',
    'Lettuce Green',
    'Mint Leaves',
    'Beetroot Ooty',
  ]);

  // Verify exact updates for Palak (product_id = "5", item_code = "22004")
  const palakUpdate = result.updatedCatalogue.find((r) => r.item_code === '22004');
  assert.ok(palakUpdate);
  assert.equal(palakUpdate.price, 29);
  assert.equal(palakUpdate.mrp_price, 30);
  assert.equal(palakUpdate.stock, 990 + 45); // 1035

  // Verify exact updates for Raw Banana (product_id = "15", item_code = "22020")
  const rawBananaUpdate = result.updatedCatalogue.find((r) => r.item_code === '22020');
  assert.ok(rawBananaUpdate);
  assert.equal(rawBananaUpdate.price, 21); // overwritten from 25 -> 21
  assert.equal(rawBananaUpdate.mrp_price, 25); // overwritten from 25 -> 25
  assert.equal(rawBananaUpdate.stock, 1 + 4); // 5

  // Verify exact updates for Papaya (product_id = "111", item_code = "22016")
  const papayaUpdate = result.updatedCatalogue.find((r) => r.item_code === '22016');
  assert.ok(papayaUpdate);
  assert.equal(papayaUpdate.price, 55);
  assert.equal(papayaUpdate.mrp_price, 55);
  assert.equal(papayaUpdate.stock, 3 + 5); // 8

  // Verify exact updates for Yellow Capsicum (product_id = "0x4r", item_code = "22014", 250 gm)
  const yellowCapsicumUpdate = result.updatedCatalogue.find((r) => r.item_code === '22014');
  assert.ok(yellowCapsicumUpdate);
  assert.equal(yellowCapsicumUpdate.price, 55); // overwritten from 69 -> 55
  assert.equal(yellowCapsicumUpdate.mrp_price, 55); // overwritten from 70 -> 55
  assert.equal(yellowCapsicumUpdate.stock, 0 + 2); // 2 in delivered_quantity mode
});

test('Manual resolution and pack-normalized stock mode work end-to-end and preserve all other fields', () => {
  // Find Rose Apple row index (index 8) and catalogue row index for item_code 22000 (Rose Apple 500g)
  const baseResult = runReconciliation(catalogueCSV, farmerCSV);
  const roseAppleItem = baseResult.ambiguousItems[0];
  assert.ok(roseAppleItem);
  const candidate500g = roseAppleItem.selectedCandidate;
  assert.ok(candidate500g);
  assert.equal(candidate500g.item_code, '22000');

  const resolvedResult = runReconciliation(catalogueCSV, farmerCSV, {
    stockMode: 'count_of_pack',
    manualResolutions: {
      [roseAppleItem.farmerRow.rowIndex]: {
        action: 'approve',
        candidateRowIndex: candidate500g.catalogueRowIndex,
      },
    },
  });

  assert.equal(resolvedResult.matchedItems.length, 5);
  assert.equal(resolvedResult.ambiguousItems.length, 0);

  // In count_of_pack mode, Yellow Capsicum (2 kg / 0.25 = 8 packs) gets +8 stock
  const yellowCapsicum = resolvedResult.updatedCatalogue.find((r) => r.item_code === '22014');
  assert.equal(yellowCapsicum?.stock, 8);

  // Rose Apple 500g (22000) gets updated price 45, MRP 50, stock 0 + 8 = 8
  const roseAppleUpdated = resolvedResult.updatedCatalogue.find((r) => r.item_code === '22000');
  assert.equal(roseAppleUpdated?.price, 45);
  assert.equal(roseAppleUpdated?.mrp_price, 50);
  assert.equal(roseAppleUpdated?.stock, 8);

  // Verify all other fields on all 814 rows are preserved without modification
  const exportedCSV = exportUpdatedCatalogueCSV(resolvedResult);
  const reParsed = parseCSV(exportedCSV);
  const origParsed = parseCSV(catalogueCSV);

  assert.equal(reParsed.headers.length, origParsed.headers.length);
  assert.deepEqual(reParsed.headers, origParsed.headers);
  assert.equal(reParsed.rawRows.length, origParsed.rawRows.length);

  for (let i = 0; i < origParsed.rawRows.length; i++) {
    const origCols = origParsed.rawRows[i];
    const newCols = reParsed.rawRows[i];
    for (let c = 0; c < origCols.length; c++) {
      const colName = origParsed.headers[c];
      if (colName !== 'price' && colName !== 'mrp_price' && colName !== 'stock') {
        assert.equal(
          newCols[c],
          origCols[c],
          `Non-target column ${colName} at row ${i + 2} was modified!`
        );
      }
    }
  }
});
