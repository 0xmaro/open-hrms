import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderOrFamily;
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/providers.dart';
import 'l10n/strings.dart';
import 'screens/attendance_screen.dart';
import 'screens/home_screen.dart';
import 'screens/leave_form.dart';
import 'screens/leave_screen.dart';
import 'screens/login_screen.dart';
import 'screens/manager_screens.dart';
import 'screens/notifications_screen.dart';
import 'screens/payslips_screen.dart';
import 'screens/profile_screen.dart';
import 'ui/theme.dart';
import 'ui/widgets.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen(sessionProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/home',
    refreshListenable: refresh,
    redirect: (context, state) {
      final session = ref.read(sessionProvider);
      final loc = state.matchedLocation;
      if (session.isLoading && !session.hasValue || session.hasError) return loc == '/splash' ? null : '/splash';
      final me = session.value;
      if (me == null) return loc == '/login' ? null : '/login';
      if (loc == '/login' || loc == '/splash') return '/home';
      if ((loc == '/approvals' && !me.canApprove) || (loc == '/team' && !me.hasTeamView)) return '/home';
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const SplashScreen()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/attendance', builder: (_, _) => const AttendanceScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/leave', builder: (_, _) => const LeaveScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/payslips', builder: (_, _) => const PayslipsScreen())]),
          StatefulShellBranch(routes: [GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen())]),
        ],
      ),
      GoRoute(path: '/leave/new', builder: (_, _) => const LeaveFormScreen()),
      GoRoute(path: '/payslips/:id', builder: (_, st) => PayslipDetailScreen(id: st.pathParameters['id']!)),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(path: '/approvals', builder: (_, _) => const ApprovalsScreen()),
      GoRoute(path: '/team', builder: (_, _) => const TeamTodayScreen()),
    ],
  );
});

/// Data shown by each bottom tab. The tabs stay alive in an IndexedStack, so without this a tab
/// kept showing what it loaded the first time (found on the emulator: a new payslip never
/// appeared until the app was restarted).
List<ProviderOrFamily> tabProviders(int index) => switch (index) {
      0 => [dashboardMeProvider, todayProvider],
      1 => [myAttendanceProvider, todayProvider],
      2 => [balancesProvider, myRequestsProvider],
      3 => [payslipsProvider],
      _ => const [],
    };

class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) {
          // Reload in the background; AsyncBody keeps showing the old data until the new data arrives.
          for (final p in tabProviders(i)) {
            ref.invalidate(p);
          }
          shell.goBranch(i, initialLocation: i == shell.currentIndex);
        },
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home), label: s.t('nav.home')),
          NavigationDestination(
              icon: const Icon(Icons.fingerprint), selectedIcon: const Icon(Icons.fingerprint), label: s.t('nav.attendance')),
          NavigationDestination(
              icon: const Icon(Icons.beach_access_outlined),
              selectedIcon: const Icon(Icons.beach_access),
              label: s.t('nav.leave')),
          NavigationDestination(
              icon: const Icon(Icons.receipt_long_outlined),
              selectedIcon: const Icon(Icons.receipt_long),
              label: s.t('nav.payslips')),
          NavigationDestination(
              icon: const Icon(Icons.person_outline), selectedIcon: const Icon(Icons.person), label: s.t('nav.profile')),
        ],
      ),
    );
  }
}

/// Shown while stored tokens are checked, or when that check failed (no network).
class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final s = S.of(context);
    return Scaffold(
      body: Center(
        child: session.hasError
            ? Column(mainAxisSize: MainAxisSize.min, children: [
                ErrorView(message: errorText(s, session.error!), onRetry: () => ref.invalidate(sessionProvider)),
                TextButton(
                  onPressed: () => ref.read(sessionProvider.notifier).logout(),
                  child: Text(s.t('profile.logout')),
                ),
              ])
            : Column(mainAxisSize: MainAxisSize.min, children: [
                Text(s.t('app.name'),
                    style: const TextStyle(fontSize: 32, fontWeight: FontWeight.w800, color: Brand.teal)),
                const SizedBox(height: 16),
                const CircularProgressIndicator(),
              ]),
      ),
    );
  }
}
