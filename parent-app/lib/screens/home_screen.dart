import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config.dart';
import 'consent_screen.dart';
import 'live_view_screen.dart';
import 'login_screen.dart';

class ChildItem {
  final String studentId;
  final String studentName;
  final String classId;
  final String className;
  final String streamPath;
  final bool hasConsent;

  ChildItem({
    required this.studentId,
    required this.studentName,
    required this.classId,
    required this.className,
    required this.streamPath,
    required this.hasConsent,
  });
}

class ClassItem {
  final String id;
  final String name;
  final String streamPath;

  ClassItem({required this.id, required this.name, required this.streamPath});
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _client = Supabase.instance.client;
  bool _loading = true;
  bool _testMode = false;
  String? _parentId;
  String _parentName = '';
  List<ChildItem> _children = [];
  List<ClassItem> _allClasses = [];
  Set<String> _livePaths = {};
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = _client.auth.currentUser;
      if (user == null) return;

      // 1. Check test_mode
      final setting = await _client
          .from('app_settings')
          .select('value')
          .eq('key', 'test_mode')
          .maybeSingle();
      final testMode = (setting?['value']?['enabled'] as bool?) ?? false;

      // 2. Fetch parent record
      final parentRow = await _client
          .from('parents')
          .select('id, name')
          .eq('user_id', user.id)
          .maybeSingle();

      final parentId = parentRow?['id'] as String?;
      final parentName = (parentRow?['name'] as String?) ?? user.email ?? 'Parent';

      // 3. Fetch children + classes + consents
      final List<ChildItem> children = [];
      if (parentId != null) {
        final links = await _client
            .from('parent_students')
            .select('student_id, students(id, name, class_id, classes(id, name, stream_path))')
            .eq('parent_id', parentId);

        final consentRows = await _client
            .from('consents')
            .select('student_id')
            .eq('parent_id', parentId)
            .eq('consent_version', AppConfig.consentVersion);
        final consentedIds = {
          for (final c in (consentRows as List)) c['student_id'] as String
        };

        for (final row in (links as List)) {
          final stu = row['students'] as Map<String, dynamic>?;
          final cls = stu?['classes'] as Map<String, dynamic>?;
          if (stu != null && cls != null) {
            final sid = stu['id'] as String;
            children.add(ChildItem(
              studentId: sid,
              studentName: stu['name'] as String,
              classId: cls['id'] as String,
              className: cls['name'] as String,
              streamPath: cls['stream_path'] as String,
              hasConsent: consentedIds.contains(sid),
            ));
          }
        }
      }

      // 4. In test_mode, fetch all classes for the "Test: all cameras" tab
      final List<ClassItem> allClasses = [];
      if (testMode) {
        final clsRows = await _client
            .from('classes')
            .select('id, name, stream_path')
            .eq('is_active', true)
            .order('name');
        for (final c in (clsRows as List)) {
          allClasses.add(ClassItem(
            id: c['id'] as String,
            name: c['name'] as String,
            streamPath: c['stream_path'] as String,
          ));
        }
      }

      // 5. Fetch live camera status from media server
      final livePaths = await _fetchLivePaths();

      if (!mounted) return;
      setState(() {
        _testMode = testMode;
        _parentId = parentId;
        _parentName = parentName;
        _children = children;
        _allClasses = allClasses;
        _livePaths = livePaths;
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Failed to load: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<Set<String>> _fetchLivePaths() async {
    try {
      final cleanDomain = AppConfig.streamDomain
          .replaceFirst(RegExp(r'^https?://'), '')
          .replaceAll('/', '');
      final isLocal = cleanDomain == 'localhost' ||
          RegExp(r'^\d{1,3}(\.\d{1,3}){3}(:\d+)?$').hasMatch(cleanDomain);
      final scheme = isLocal ? 'http' : 'https';
      final res = await http
          .get(Uri.parse('$scheme://$cleanDomain/live-paths'))
          .timeout(const Duration(seconds: 4));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final list = (data['livePaths'] as List?) ?? [];
        return list.map((e) => e.toString()).toSet();
      }
    } catch (_) {
      // Server might not be reachable yet during local setup; treat all as offline
    }
    return {};
  }

  Future<void> _openChildStream(ChildItem child) async {
    // In production mode, require one-time consent per child before opening stream
    if (!_testMode && !child.hasConsent && _parentId != null) {
      final accepted = await Navigator.of(context).push<bool>(
        MaterialPageRoute(
          builder: (_) => ConsentScreen(
            parentId: _parentId!,
            studentId: child.studentId,
            studentName: child.studentName,
            className: child.className,
          ),
        ),
      );
      if (accepted != true) return;
      await _loadData();
    }

    if (!mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LiveViewScreen(
          classId: child.classId,
          title: '${child.className} • ${child.studentName}',
        ),
      ),
    );
  }

  Future<void> _signOut() async {
    await _client.auth.signOut();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

  Widget _liveBadge(String streamPath) {
    final isLive = _livePaths.contains(streamPath);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: isLive ? Colors.green.shade100 : Colors.grey.shade200,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.circle,
            size: 10,
            color: isLive ? Colors.green.shade700 : Colors.grey.shade600,
          ),
          const SizedBox(width: 6),
          Text(
            isLive ? 'Live' : 'Offline',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: isLive ? Colors.green.shade800 : Colors.grey.shade700,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMyChildrenList() {
    if (_children.isEmpty) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'No children linked to your account yet. Please contact the school admin.',
            textAlign: TextAlign.center,
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: _children.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, index) {
          final child = _children[index];
          return Card(
            child: ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              leading: CircleAvatar(
                child: Text(child.studentName.isNotEmpty ? child.studentName[0] : '?'),
              ),
              title: Text(child.studentName, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text(
                child.hasConsent || _testMode
                    ? child.className
                    : '${child.className} • Consent needed',
              ),
              trailing: _liveBadge(child.streamPath),
              onTap: () => _openChildStream(child),
            ),
          );
        },
      ),
    );
  }

  Widget _buildAllCamerasList() {
    return Column(
      children: [
        Container(
          width: double.infinity,
          color: Colors.amber.shade100,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: const Text(
            'TEST MODE ON: All school cameras are visible. Turn off before real use.',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _loadData,
            child: ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: _allClasses.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final cls = _allClasses[index];
                return Card(
                  child: ListTile(
                    leading: const Icon(Icons.videocam_outlined),
                    title: Text(cls.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('Path: ${cls.streamPath}'),
                    trailing: _liveBadge(cls.streamPath),
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => LiveViewScreen(
                            classId: cls.id,
                            title: '${cls.name} (Test)',
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final tabCount = _testMode ? 2 : 1;

    return DefaultTabController(
      length: tabCount,
      child: Scaffold(
        appBar: AppBar(
          title: Text('ClassView • $_parentName'),
          actions: [
            IconButton(
              icon: const Icon(Icons.refresh),
              tooltip: 'Refresh',
              onPressed: _loadData,
            ),
            IconButton(
              icon: const Icon(Icons.logout),
              tooltip: 'Sign out',
              onPressed: _signOut,
            ),
          ],
          bottom: _testMode
              ? const TabBar(
                  tabs: [
                    Tab(text: 'My Children'),
                    Tab(text: 'Test: all cameras'),
                  ],
                )
              : null,
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? Center(child: Text(_error!))
                : _testMode
                    ? TabBarView(
                        children: [
                          _buildMyChildrenList(),
                          _buildAllCamerasList(),
                        ],
                      )
                    : _buildMyChildrenList(),
      ),
    );
  }
}
