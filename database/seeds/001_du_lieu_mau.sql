-- Dữ liệu cho môi trường dev/test/demo.
-- MB01-82 (bản dự thảo 07/12/2026, chờ PO/BA Nguyễn Tài Vinh xác nhận với khách sạn):
-- 10 hạng phòng lấy theo danh mục phòng công khai của The Myst Dong Khoi trên Expedia
-- (tên hạng, diện tích, loại giường, sức chứa, ban công, bồn tắm sục, tiện nghi chung).
-- Các giá trị sau là GIẢ ĐỊNH, đánh dấu "gđ" ở từng dòng: giá/đêm, số phòng mỗi hạng,
-- số phòng/tầng, hướng nhìn khi nguồn không ghi, toàn bộ thông số Phòng Gia đình.
-- Thương hiệu hiển thị vẫn là tên tạm "Mộc Lam Boutique Hotel" (SRS Phụ lục A, mục 1).

-- Vai trò (BR05)
INSERT INTO roles (code, name, is_staff) VALUES
  ('guest',        'Khách',          FALSE),
  ('receptionist', 'Lễ tân',         TRUE),
  ('admin',        'Quản trị viên',  TRUE);

-- Quyền theo màn hình quản trị A02–A10 và chức năng của Khách
INSERT INTO permissions (code, name, module, sort_order) VALUES
  ('profile.manage',     'Xem, sửa hồ sơ cá nhân',                  'Tài khoản',  10),
  ('bookings.own',       'Xem và hủy đơn của mình',                 'Tài khoản',  20),
  ('favorites.manage',   'Danh sách yêu thích',                     'Tài khoản',  30),
  ('dashboard.view',     'Dashboard rút gọn (A02)',                 'Quản trị',   40),
  ('reports.view',       'Báo cáo doanh thu, lấp đầy đầy đủ (A02)', 'Quản trị',   50),
  ('bookings.manage',    'Quản lý đơn đặt phòng (A03)',             'Quản trị',   60),
  ('calendar.manage',    'Lịch phòng, khóa bảo trì (A04)',          'Quản trị',   70),
  ('inbox.manage',       'Hộp thư lễ tân (A05)',                    'Quản trị',   80),
  ('rooms.manage',       'Hạng phòng và phòng (A06)',               'Quản trị',   90),
  ('rates.manage',       'Bảng giá, gói giá, add-ons (A07)',        'Quản trị',  100),
  ('promotions.manage',  'Mã ưu đãi (A08)',                         'Quản trị',  110),
  ('knowledge.manage',   'Tri thức AI, nhật ký AI (A09)',           'Quản trị',  120),
  ('users.manage',       'Người dùng và phân quyền (A10)',          'Quản trị',  130),
  ('permissions.view',   'Xem ma trận quyền (A10)',                 'Quản trị',  140);

-- Ma trận quyền: Lễ tân thấy Dashboard rút gọn, Đơn, Lịch phòng, Hộp thư (BR05)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON
  (r.code = 'guest'        AND p.code IN ('profile.manage', 'bookings.own', 'favorites.manage')) OR
  (r.code = 'receptionist' AND p.code IN ('profile.manage', 'dashboard.view', 'bookings.manage',
                                          'calendar.manage', 'inbox.manage', 'permissions.view')) OR
  (r.code = 'admin'        AND p.code NOT IN ('bookings.own', 'favorites.manage'));

-- 12 tiện nghi (Figma P04), tên chỉnh theo tiện nghi phòng của The Myst trên Expedia
INSERT INTO amenities (code, name_vi, name_en, icon, sort_order) VALUES
  ('wifi',            'Wi-Fi miễn phí',                 'Free Wi-Fi',                 'wifi',        1),
  ('dieu-hoa',        'Điều hòa',                       'Air conditioning',           'snowflake',   2),
  ('tv',              'TV LED 40" truyền hình cáp',     '40" LED TV with cable',      'tv',          3),
  ('minibar',         'Minibar',                        'Minibar',                    'wine',        4),
  ('may-pha-ca-phe',  'Ấm đun, trà và cà phê miễn phí', 'Kettle, free tea & coffee',  'coffee',      5),
  ('ket-sat',         'Két sắt vừa laptop',             'Laptop-size safe',           'lock',        6),
  ('ao-choang',       'Áo choàng tắm, dép đi trong phòng', 'Bathrobes and slippers',  'shirt',       7),
  ('may-say-toc',     'Máy sấy tóc',                    'Hair dryer',                 'wind',        8),
  ('ban-lam-viec',    'Bàn làm việc',                   'Work desk',                  'desk',        9),
  ('voi-sen-mua',     'Bồn tắm sục và vòi sen riêng',   'Jetted tub and separate shower', 'shower', 10),
  ('do-ve-sinh-huu-co','Đồ vệ sinh cao cấp',            'Designer toiletries',        'leaf',       11),
  ('rem-can-sang',    'Rèm cản sáng, phòng cách âm',    'Blackout drapes, soundproofed', 'moon',    12);

-- 10 hạng phòng. Cột: diện tích, giường, người lớn, trẻ em, hướng nhìn, ban công, bồn tắm, giá/đêm (gđ)
INSERT INTO room_types (slug, name_vi, name_en, short_description, area_m2, bed_type, max_adults, max_children,
                        view_type, has_balcony, bathtub_type, base_price, weekend_surcharge_pct, images, popularity, sort_order)
VALUES
  ('dong-khoi-balcony-double', 'Phòng Đôi Ban Công Đồng Khởi', 'Dong Khoi Balcony Double Room',
   'Giường Queen, ban công nhìn xuống phố Đồng Khởi, bồn tắm sục và vòi sen riêng.',
   40, 'queen', 2, 1, 'pho', TRUE, 'trong-nha', 3200000, 10,               -- hướng phố: gđ theo tên hạng
   '["/images/rooms/dong-khoi-balcony-double-01.jpg"]', 80, 1),
  ('dong-khoi-balcony-twin', 'Phòng Hai Giường Ban Công Đồng Khởi', 'Dong Khoi Balcony Twin Room',
   'Hai giường đơn, ban công hướng phố Đồng Khởi, hợp với bạn bè hoặc đồng nghiệp.',
   40, 'twin', 2, 1, 'pho', TRUE, 'trong-nha', 3300000, 10,               -- hướng phố: gđ
   '["/images/rooms/dong-khoi-balcony-twin-01.jpg"]', 60, 2),
  ('saigon-balcony-double', 'Phòng Đôi Ban Công Sài Gòn', 'Saigon Balcony Double Room',
   'Giường Queen, ban công phủ cây xanh hướng về sông Sài Gòn.',
   40, 'queen', 2, 1, 'song', TRUE, 'trong-nha', 3400000, 10,             -- view sông: gđ, nguồn không ghi
   '["/images/rooms/saigon-balcony-double-01.jpg"]', 85, 3),
  ('saigon-balcony-twin', 'Phòng Hai Giường Ban Công Sài Gòn', 'Saigon Balcony Twin Room',
   'Hai giường đơn, ban công hướng sông Sài Gòn, bồn tắm sục.',
   40, 'twin', 2, 1, 'song', TRUE, 'trong-nha', 3500000, 10,              -- view sông: gđ
   '["/images/rooms/saigon-balcony-twin-01.jpg"]', 55, 4),
  ('verdant-calm-balcony-double', 'Phòng Đôi Ban Công Verdant Calm', 'Verdant Calm Balcony Double Room',
   'Giường King, ban công ngập cây xanh nhìn ra thành phố, dành riêng cho 2 người.',
   42, 'king', 2, 0, 'pho', TRUE, 'trong-nha', 3600000, 10,
   '["/images/rooms/verdant-calm-balcony-double-01.jpg"]', 70, 5),
  ('serene-corner-balcony-double', 'Phòng Đôi Góc Ban Công Serene', 'Serene Corner Balcony Double Room',
   'Phòng góc hai mặt kính, giường King, ban công nhìn toàn cảnh thành phố.',
   46, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 3900000, 10,
   '["/images/rooms/serene-corner-balcony-double-01.jpg"]', 75, 6),
  ('serene-corner-balcony-twin', 'Phòng Hai Giường Góc Ban Công Serene', 'Serene Corner Balcony Twin Room',
   'Phòng góc rộng với hai giường đơn và ban công nhìn thành phố.',
   46, 'twin', 2, 1, 'pho', TRUE, 'trong-nha', 4000000, 10,
   '["/images/rooms/serene-corner-balcony-twin-01.jpg"]', 45, 7),
  ('saigon-signature-balcony', 'Phòng Saigon Signature Ban Công', 'Saigon Signature Balcony',
   'Hạng phòng đặc trưng 50 m², giường King, ban công lớn và góc làm việc riêng.',
   50, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 4500000, 10,
   '["/images/rooms/saigon-signature-balcony-01.jpg"]', 65, 8),
  ('family-two-double', 'Phòng Gia Đình Hai Giường Đôi', 'Double Room with Two Double Beds',
   'Hai giường đôi cho gia đình hoặc nhóm 4 người, cửa sổ nhìn vào sân trong.',
   48, 'queen', 4, 0, 'noi-khu', FALSE, 'trong-nha', 4800000, 10,         -- diện tích, hướng, ban công: gđ
   '["/images/rooms/family-two-double-01.jpg"]', 40, 9),
  ('the-myst-suite', 'The Myst Suite Ban Công', 'The Myst Suite with Balcony',
   'Suite 70 m² có phòng khách riêng, giường King và ban công nhìn thành phố.',
   70, 'king', 2, 1, 'pho', TRUE, 'trong-nha', 7500000, 10,
   '["/images/rooms/the-myst-suite-01.jpg"]', 50, 10);

-- Tiện nghi theo hạng phòng: nguồn ghi 11 tiện nghi chung cho mọi phòng;
-- bàn làm việc chỉ gán cho Signature và Suite (gđ)
INSERT INTO room_type_amenities (room_type_id, amenity_id)
SELECT rt.id, a.id FROM room_types rt JOIN amenities a ON
  a.code <> 'ban-lam-viec'
  OR rt.slug IN ('saigon-signature-balcony', 'the-myst-suite');

-- Phòng vật lý: 94 phòng, tầng 2 – 12; số phòng mỗi hạng và vị trí là gđ
-- (nguồn ghi tổng 108 phòng, gồm cả căn hộ không đưa vào website)
INSERT INTO rooms (room_type_id, room_number, floor)
SELECT rt.id, v.room_number, v.floor FROM (VALUES
  ('dong-khoi-balcony-double', '201', 2), ('dong-khoi-balcony-double', '202', 2), ('dong-khoi-balcony-double', '203', 2), ('dong-khoi-balcony-double', '204', 2), ('dong-khoi-balcony-double', '205', 2), ('dong-khoi-balcony-double', '206', 2), ('dong-khoi-balcony-double', '207', 2), ('dong-khoi-balcony-double', '208', 2), ('dong-khoi-balcony-double', '209', 2), ('dong-khoi-balcony-double', '210', 2), ('dong-khoi-balcony-double', '301', 3), ('dong-khoi-balcony-double', '302', 3), ('dong-khoi-balcony-double', '303', 3), ('dong-khoi-balcony-double', '304', 3),
  ('dong-khoi-balcony-twin', '305', 3), ('dong-khoi-balcony-twin', '306', 3), ('dong-khoi-balcony-twin', '307', 3), ('dong-khoi-balcony-twin', '308', 3), ('dong-khoi-balcony-twin', '309', 3), ('dong-khoi-balcony-twin', '310', 3), ('dong-khoi-balcony-twin', '401', 4), ('dong-khoi-balcony-twin', '402', 4), ('dong-khoi-balcony-twin', '403', 4), ('dong-khoi-balcony-twin', '404', 4), ('dong-khoi-balcony-twin', '405', 4), ('dong-khoi-balcony-twin', '406', 4),
  ('saigon-balcony-double', '407', 4), ('saigon-balcony-double', '408', 4), ('saigon-balcony-double', '409', 4), ('saigon-balcony-double', '410', 4), ('saigon-balcony-double', '501', 5), ('saigon-balcony-double', '502', 5), ('saigon-balcony-double', '503', 5), ('saigon-balcony-double', '504', 5), ('saigon-balcony-double', '505', 5), ('saigon-balcony-double', '506', 5), ('saigon-balcony-double', '507', 5), ('saigon-balcony-double', '508', 5), ('saigon-balcony-double', '509', 5), ('saigon-balcony-double', '510', 5),
  ('saigon-balcony-twin', '601', 6), ('saigon-balcony-twin', '602', 6), ('saigon-balcony-twin', '603', 6), ('saigon-balcony-twin', '604', 6), ('saigon-balcony-twin', '605', 6), ('saigon-balcony-twin', '606', 6), ('saigon-balcony-twin', '607', 6), ('saigon-balcony-twin', '608', 6), ('saigon-balcony-twin', '609', 6), ('saigon-balcony-twin', '610', 6),
  ('verdant-calm-balcony-double', '701', 7), ('verdant-calm-balcony-double', '702', 7), ('verdant-calm-balcony-double', '703', 7), ('verdant-calm-balcony-double', '704', 7), ('verdant-calm-balcony-double', '705', 7), ('verdant-calm-balcony-double', '706', 7), ('verdant-calm-balcony-double', '707', 7), ('verdant-calm-balcony-double', '708', 7), ('verdant-calm-balcony-double', '709', 7), ('verdant-calm-balcony-double', '710', 7),
  ('serene-corner-balcony-double', '801', 8), ('serene-corner-balcony-double', '802', 8), ('serene-corner-balcony-double', '803', 8), ('serene-corner-balcony-double', '804', 8), ('serene-corner-balcony-double', '805', 8), ('serene-corner-balcony-double', '806', 8), ('serene-corner-balcony-double', '807', 8), ('serene-corner-balcony-double', '808', 8), ('serene-corner-balcony-double', '809', 8), ('serene-corner-balcony-double', '810', 8),
  ('serene-corner-balcony-twin', '901', 9), ('serene-corner-balcony-twin', '902', 9), ('serene-corner-balcony-twin', '903', 9), ('serene-corner-balcony-twin', '904', 9), ('serene-corner-balcony-twin', '905', 9), ('serene-corner-balcony-twin', '906', 9), ('serene-corner-balcony-twin', '907', 9), ('serene-corner-balcony-twin', '908', 9),
  ('saigon-signature-balcony', '909', 9), ('saigon-signature-balcony', '910', 9), ('saigon-signature-balcony', '1001', 10), ('saigon-signature-balcony', '1002', 10), ('saigon-signature-balcony', '1003', 10), ('saigon-signature-balcony', '1004', 10), ('saigon-signature-balcony', '1005', 10), ('saigon-signature-balcony', '1006', 10), ('saigon-signature-balcony', '1007', 10), ('saigon-signature-balcony', '1008', 10),
  ('family-two-double', '1009', 10), ('family-two-double', '1010', 10), ('family-two-double', '1101', 11), ('family-two-double', '1102', 11), ('family-two-double', '1103', 11), ('family-two-double', '1104', 11),
  ('the-myst-suite', '1201', 12), ('the-myst-suite', '1202', 12), ('the-myst-suite', '1203', 12), ('the-myst-suite', '1204', 12)
) AS v(slug, room_number, floor) JOIN room_types rt ON rt.slug = v.slug;
