import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:video_player/video_player.dart';

class LiveViewScreen extends StatefulWidget {
  final String classId;
  final String title;

  const LiveViewScreen({
    super.key,
    required this.classId,
    required this.title,
  });

  @override
  State<LiveViewScreen> createState() => _LiveViewScreenState();
}

class _LiveViewScreenState extends State<LiveViewScreen> {
  static const _securityChannel = MethodChannel('classview/security');

  VideoPlayerController? _controller;
  Timer? _refreshTimer;
  String? _logId;
  bool _loading = true;
  bool _offline = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _setSecureScreen(true);
    _startStream();
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _controller?.dispose();
    _logViewEnd();
    _setSecureScreen(false);
    super.dispose();
  }

  /// Block screenshots & screen recording on Android (FLAG_SECURE).
  Future<void> _setSecureScreen(bool enable) async {
    try {
      await _securityChannel.invokeMethod(enable ? 'enableSecure' : 'disableSecure');
    } catch (_) {
      // Ignore on non-Android platforms
    }
  }

  /// Request a fresh 5-minute JWT + HLS URL from Supabase Edge Function
  /// and start (or seamlessly swap) the video player.
  Future<void> _startStream({bool isRefresh = false}) async {
    if (!isRefresh && mounted) {
      setState(() {
        _loading = true;
        _offline = false;
        _errorMessage = null;
      });
    }

    try {
      final res = await Supabase.instance.client.functions.invoke(
        'get-stream-token',
        body: {'class_id': widget.classId},
      );

      if (res.status != 200) {
        final data = res.data;
        final msg = (data is Map && data['error'] != null)
            ? data['error'].toString()
            : 'Access denied (status ${res.status})';
        if (mounted) {
          setState(() {
            _loading = false;
            _errorMessage = msg;
          });
        }
        return;
      }

      final payload = res.data as Map<String, dynamic>;
      // Token & hlsUrl are kept strictly in memory (never written to disk).
      final hlsUrl = payload['hlsUrl'] as String;
      final expiresIn = (payload['expiresIn'] as num?)?.toInt() ?? 300;
      _logId ??= payload['logId'] as String?;

      final newController = VideoPlayerController.networkUrl(Uri.parse(hlsUrl));
      await newController.initialize();
      await newController.play();

      final oldController = _controller;
      _controller = newController;
      if (oldController != null) {
        await oldController.dispose();
      }

      // Schedule token refresh 45 seconds before the 5-minute JWT expires.
      _refreshTimer?.cancel();
      final refreshAfter = Duration(seconds: (expiresIn - 45).clamp(30, 270));
      _refreshTimer = Timer(refreshAfter, () => _startStream(isRefresh: true));

      if (mounted) {
        setState(() {
          _loading = false;
          _offline = false;
          _errorMessage = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _offline = true;
        });
      }
    }
  }

  Future<void> _logViewEnd() async {
    final id = _logId;
    if (id == null) return;
    try {
      await Supabase.instance.client
          .from('view_logs')
          .update({'ended_at': DateTime.now().toUtc().toIso8601String()})
          .eq('id', id);
    } catch (_) {
      // Best-effort audit update on exit
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(widget.title),
        // Intentionally NO share or download buttons
      ),
      body: Center(
        child: _loading
            ? const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircularProgressIndicator(color: Colors.white),
                  SizedBox(height: 16),
                  Text('Connecting to classroom camera...', style: TextStyle(color: Colors.white70)),
                ],
              )
            : _errorMessage != null
                ? Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.lock_outline, size: 48, color: Colors.amber),
                        const SizedBox(height: 12),
                        Text(
                          _errorMessage!,
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Colors.white, fontSize: 16),
                        ),
                      ],
                    ),
                  )
                : _offline || _controller == null || !_controller!.value.isInitialized
                    ? Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.videocam_off_outlined, size: 56, color: Colors.white54),
                          const SizedBox(height: 12),
                          const Text(
                            'Camera is currently offline',
                            style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            'The teacher has not started the stream yet.',
                            style: TextStyle(color: Colors.white60),
                          ),
                          const SizedBox(height: 20),
                          OutlinedButton.icon(
                            onPressed: () => _startStream(),
                            icon: const Icon(Icons.refresh, color: Colors.white),
                            label: const Text('Retry', style: TextStyle(color: Colors.white)),
                          ),
                        ],
                      )
                    : AspectRatio(
                        aspectRatio: _controller!.value.aspectRatio,
                        child: VideoPlayer(_controller!),
                      ),
      ),
    );
  }
}
