import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from domain import normalize_quote, calculate, clarification_cards, catalogue_warnings, latex_document


class QuoteTests(unittest.TestCase):
    def quote(self, price=357.49, quantity=4):
        return normalize_quote({"customer":{"name":"Demo"},"items":[{"product":"Honeycomb Pleated Blinds","quantity":quantity,"unitPrice":price}]})

    def test_penny_rounding_and_deposit(self):
        c=calculate(self.quote())
        self.assertEqual(c["total"],142996)
        self.assertEqual(c["deposit"],71498)
        self.assertEqual(c["deposit"]+c["balance"],c["total"])

    def test_discount_before_vat_and_deposit(self):
        q=self.quote(100,2)
        q["finance"].update(discount=10,vatEnabled=True,vatRate=20,deposit=50)
        c=calculate(q)
        self.assertEqual((c["subtotal"],c["discount"],c["vat"],c["total"],c["deposit"]),(20000,2000,3600,21600,10800))

    def test_unknown_price_stays_unknown(self):
        q=self.quote(None)
        self.assertFalse(calculate(q)["complete"])
        self.assertIsNone(calculate(q)["lines"][0])
        self.assertTrue(any(c["path"]=="items.0.unitPrice" for c in clarification_cards(q)))
        self.assertIn("Draft: pricing fields remain incomplete",latex_document(q))

    def test_skip_closes_question_without_fabricating_value(self):
        q=self.quote(None)
        q["skipped"]=["items.0.unitPrice"]
        self.assertFalse(any(c["path"]=="items.0.unitPrice" for c in clarification_cards(q)))
        self.assertIsNone(q["items"][0]["unitPrice"])

    def test_catalogue_unit_conversion(self):
        q=self.quote()
        q["items"][0].update(product="BlindMax LX-100 (The Pure Pleat)",width=210,unit="cm")
        self.assertEqual(len(catalogue_warnings(q)),1)

    def test_tex_data_is_escaped(self):
        q=self.quote()
        q["customer"]["name"]=r"Demo & Co 50% \input{/etc/passwd}"
        tex=latex_document(q)
        self.assertIn(r"Demo \& Co 50\%",tex)
        self.assertNotIn(r"\input{/etc/passwd}",tex)

    def test_hidden_columns_and_no_zero_discount_label(self):
        q=self.quote()
        q["appearance"].update(showUnitPrice=False,showDimensions=False)
        tex=latex_document(q)
        self.assertNotIn("Unit price",tex)
        self.assertNotIn("Dimensions",tex)
        self.assertNotIn("Discount (",tex)

    def test_negative_and_nonfinite_fields_are_not_used(self):
        q=self.quote(-2,0)
        self.assertIsNone(q["items"][0]["unitPrice"])
        self.assertIsNone(q["items"][0]["quantity"])
        self.assertIsNone(normalize_quote({"items":[{"width":"NaN"}]})["items"][0]["width"])
        self.assertIsNone(normalize_quote({"items":[{"width":0}]})["items"][0]["width"])

    def test_row_limit_does_not_silently_truncate(self):
        with self.assertRaises(ValueError):normalize_quote({"items":[{}]*201})

    def test_payment_text_matches_deposit(self):
        q=normalize_quote({"finance":{"deposit":40}})
        self.assertTrue(q["terms"]["payment"].startswith("40% deposit"))
        self.assertIn("40\\% deposit",latex_document(q))


if __name__=="__main__":unittest.main()
