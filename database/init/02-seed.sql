-- Sample data so the app has something to show on first start.

INSERT INTO customers (full_name, email, phone) VALUES
    ('Amara Okafor',    'amara.okafor@example.com',    '+234 803 555 0101'),
    ('Kwame Mensah',    'kwame.mensah@example.com',    '+233 24 555 0102'),
    ('Ngozi Tchamba',   'ngozi.tchamba@example.com',   '+237 6 55 55 01 03'),
    ('Daniel Brooks',   'daniel.brooks@example.com',   '+1 416 555 0104');

INSERT INTO accounts (account_number, customer_id, account_type, currency, balance) VALUES
    ('LTF-1000-0001', 1, 'checking', 'USD', 2500.00),
    ('LTF-1000-0002', 1, 'savings',  'USD', 10000.00),
    ('LTF-1000-0003', 2, 'checking', 'USD', 1800.50),
    ('LTF-1000-0004', 3, 'business', 'USD', 45250.00),
    ('LTF-1000-0005', 4, 'savings',  'USD', 7300.75);

INSERT INTO transactions (account_id, type, amount, balance_after, description, reference) VALUES
    (1, 'deposit',  2500.00,  2500.00,  'Opening deposit', 'OPEN-0001'),
    (2, 'deposit',  10000.00, 10000.00, 'Opening deposit', 'OPEN-0002'),
    (3, 'deposit',  1800.50,  1800.50,  'Opening deposit', 'OPEN-0003'),
    (4, 'deposit',  45250.00, 45250.00, 'Opening deposit', 'OPEN-0004'),
    (5, 'deposit',  7300.75,  7300.75,  'Opening deposit', 'OPEN-0005');
