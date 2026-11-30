-- Facturación del albarán: si ya se ha facturado y con qué número de factura.
-- Es información interna del taller (decidido con el taller): NO sale en el PDF.
--
-- El número es texto libre (admite "F-2026/031") y opcional: se puede marcar
-- como facturado y apuntar el número después. Y NO es único: una factura puede
-- juntar varios albaranes.
--
-- Los albaranes que ya hay quedan como "sin facturar".

ALTER TABLE albaranes ADD COLUMN facturado      boolean     NOT NULL DEFAULT false;
ALTER TABLE albaranes ADD COLUMN numero_factura varchar(50);
