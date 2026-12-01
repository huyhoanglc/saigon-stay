import "package:flutter_test/flutter_test.dart";
import "package:material_ui/material_ui.dart";
import "package:shared_preferences/shared_preferences.dart";

import "package:saigon_stay/models/room.dart";
import "package:saigon_stay/screens/account_screen.dart";
import "package:saigon_stay/screens/auth_screen.dart";
import "package:saigon_stay/screens/favorites_screen.dart";
import "package:saigon_stay/screens/filter_sheet.dart";
import "package:saigon_stay/api/api_client.dart";
import "package:saigon_stay/state/app_state.dart";
import "package:saigon_stay/theme/app_theme.dart";
import "package:saigon_stay/widgets/cost_estimator.dart";
import "package:saigon_stay/widgets/room_card.dart";

// Dựng thử từng màn hình (không gọi mạng) để bắt lỗi bố cục: tràn chữ, nút rộng vô hạn...
Future<AppState> createState() async {
  SharedPreferences.setMockInitialValues({});
  final AppState state = AppState();
  state.prefs = await SharedPreferences.getInstance();
  await state.translator.load("vi");
  return state;
}

Widget wrap(AppState state, Widget child, {Brightness brightness = Brightness.light}) {
  return AppScope(
    state: state,
    child: MaterialApp(theme: buildTheme(brightness), home: child),
  );
}

Room sampleRoom() {
  return Room.fromJson({
    "_id": "r1",
    "code": "P203",
    "layout": "1br",
    "size": 32,
    "maxOccupants": 2,
    "floor": 2,
    "price": 8200000,
    "originalPrice": 9000000,
    "depositMonths": 1,
    "minLeaseMonths": 6,
    "status": "upcoming",
    "availableFrom": "2026-12-20T00:00:00.000Z",
    "isHot": true,
    "images": [],
    "building": {
      "_id": "b1",
      "name": "Lê Văn Sỹ",
      "isNewOpening": true,
      "roadType": "car_alley",
      "address": {"street": "Lê Văn Sỹ", "ward": "Phường Nhiêu Lộc", "area": "Quận 3"},
      "fees": {
        "electricity": {"pricing": "fixed", "amount": 3800, "unit": "kwh"},
        "water": {"pricing": "fixed", "amount": 100000, "unit": "person"},
        "wifi": {"pricing": "fixed", "amount": 100000, "unit": "room"},
      },
    },
  });
}

void main() {
  testWidgets("Card phòng và ước tính chi phí", (tester) async {
    final AppState state = (await tester.runAsync(createState))!;
    final Room room = sampleRoom();
    // Màn hình cao để dựng hết danh sách (ListView chỉ dựng phần đang thấy)
    await tester.binding.setSurfaceSize(const Size(400, 2400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      wrap(
        state,
        Scaffold(
          body: ListView(
            children: [
              RoomCard(room: room),
              SizedBox(height: 300, child: Row(children: [RoomCardCompact(room: room)])),
              CostEstimator(room: room),
            ],
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.text("8.200.000 ₫", findRichText: true), findsWidgets);
    // 8.200.000 + 3.800 × 100 kWh + 100.000 × 2 người + 100.000 wifi
    expect(find.text("8.880.000 ₫"), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets("Tab Quan tâm trống và có phòng", (tester) async {
    final AppState state = (await tester.runAsync(createState))!;
    await tester.pumpWidget(wrap(state, FavoritesScreen(onBrowse: () {})));
    expect(find.text("Bạn chưa quan tâm căn hộ nào."), findsOneWidget);

    await tester.runAsync(() => state.toggleFavorite(sampleRoom()));
    await tester.pump();
    expect(find.byType(RoomCard), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets("Tab Tài khoản (chưa đăng nhập, giao diện tối)", (tester) async {
    final AppState state = (await tester.runAsync(createState))!;
    await tester.pumpWidget(wrap(state, const AccountScreen(), brightness: Brightness.dark));
    expect(find.text("Bạn chưa đăng nhập"), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets("Màn đăng nhập / đăng ký", (tester) async {
    final AppState state = (await tester.runAsync(createState))!;
    await tester.pumpWidget(wrap(state, const AuthScreen()));
    expect(find.text("Quên mật khẩu?"), findsOneWidget);
    await tester.tap(find.text("Tạo tài khoản").last);
    await tester.pump();
    expect(find.text("Nhập lại mật khẩu"), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets("Bảng bộ lọc", (tester) async {
    final AppState state = (await tester.runAsync(createState))!;
    await tester.pumpWidget(
      wrap(
        state,
        Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(onPressed: () => showFilterSheet(context, RoomQuery()), child: const Text("open")),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text("open"));
    await tester.pumpAndSettle();
    expect(find.text("Xem kết quả"), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
