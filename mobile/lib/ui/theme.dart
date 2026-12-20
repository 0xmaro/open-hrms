import 'package:material_ui/material_ui.dart';

/// Mawrid brand colours (same as the web dashboard).
class Brand {
  static const teal = Color(0xFF0E5E58);
  static const tealDark = Color(0xFF0A4743);
  static const accent = Color(0xFFF2B544);
  static const ink = Color(0xFF15211F);
  static const muted = Color(0xFF5E6B69);
  static const surface = Color(0xFFF6F8F7);
  static const danger = Color(0xFFB3261E);
  static const success = Color(0xFF1E7A4C);
  static const warning = Color(0xFFB7791F);
}

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: Brand.teal,
    primary: Brand.teal,
    secondary: Brand.accent,
    surface: Colors.white,
    error: Brand.danger,
  );
  final base = ThemeData(colorScheme: scheme, useMaterial3: true, scaffoldBackgroundColor: Brand.surface);
  return base.copyWith(
    appBarTheme: const AppBarTheme(
      backgroundColor: Brand.surface,
      foregroundColor: Brand.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE3E8E7)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: Brand.teal.withValues(alpha: 0.12),
    ),
  );
}
