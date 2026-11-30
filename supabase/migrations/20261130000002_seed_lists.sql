-- Default list values (from the "Lists" sheet of the original Excel tracker).

insert into currencies (code, name, symbol, decimals, sort) values
  ('TZS', 'Tanzanian Shilling', 'TSh', 0, 1),
  ('JPY', 'Japanese Yen', '¥', 0, 2),
  ('USD', 'US Dollar', '$', 2, 3),
  ('PKR', 'Pakistani Rupee', 'Rs', 0, 4);

insert into vehicle_statuses (name, sort, is_in_transit, is_system, color) values
  ('Purchased', 1, false, true, 'slate'),
  ('In Transit', 2, true, true, 'sky'),
  ('Arrived', 3, false, false, 'indigo'),
  ('Customs Clearance', 4, false, false, 'violet'),
  ('Ready for Sale', 5, false, true, 'emerald'),
  ('Reserved', 6, false, true, 'amber'),
  ('Sold', 7, false, true, 'zinc'),
  ('Archived', 99, false, true, 'stone');

insert into expense_categories (name, type, sort, is_system) values
  ('RIKSO', 'vehicle', 1, true),
  ('Inspection Charges', 'vehicle', 2, true),
  ('Repair and Maintenance', 'vehicle', 3, true),
  ('Local Transport', 'vehicle', 4, true),
  ('Port Charges', 'vehicle', 5, true),
  ('Customs / Duties', 'vehicle', 6, true),
  ('Clearing Charges', 'vehicle', 7, true),
  ('Registration Charges', 'vehicle', 8, true),
  ('Auction Fees', 'vehicle', 9, true),
  ('Insurance', 'vehicle', 10, true),
  ('VAT', 'vehicle', 11, true),
  ('Direct Shipping (non-container)', 'vehicle', 12, true),
  ('Other Expenses', 'vehicle', 13, true),
  ('Office Rent', 'general', 101, true),
  ('Internet', 'general', 102, true),
  ('Salaries', 'general', 103, true),
  ('Marketing', 'general', 104, true),
  ('Bank Charges', 'general', 105, true),
  ('Fuel', 'general', 106, true),
  ('Other General Expense', 'general', 107, true);

insert into lookups (kind, value, sort, is_system) values
  ('vehicle_source', 'Japan Import', 1, true),
  ('vehicle_source', 'Local Tanzania', 2, true),
  ('purchase_source', 'Japan', 1, true),
  ('purchase_source', 'Tanzania', 2, true),
  ('payment_method', 'Cash', 1, true),
  ('payment_method', 'Bank Transfer', 2, true),
  ('payment_method', 'Mobile Money', 3, true),
  ('payment_method', 'Card', 4, true),
  ('payment_method', 'Other', 5, true),
  ('supplier_type', 'Auction / Exporter', 1, true),
  ('supplier_type', 'Local Seller', 2, true),
  ('supplier_type', 'Shipping', 3, true),
  ('supplier_type', 'Inspection', 4, true),
  ('supplier_type', 'Clearing Agent', 5, true),
  ('supplier_type', 'Transport', 6, true),
  ('supplier_type', 'Repair / Garage', 7, true),
  ('supplier_type', 'Exchange / Bank', 8, true),
  ('supplier_type', 'Other', 9, true);
