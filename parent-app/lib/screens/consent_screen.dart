import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config.dart';

/// Parental Consent Screen (shown once per child before viewing their classroom).
/// Text matches docs/consent-text.md.
class ConsentScreen extends StatefulWidget {
  final String parentId;
  final String studentId;
  final String studentName;
  final String className;

  const ConsentScreen({
    super.key,
    required this.parentId,
    required this.studentId,
    required this.studentName,
    required this.className,
  });

  @override
  State<ConsentScreen> createState() => _ConsentScreenState();
}

class _ConsentScreenState extends State<ConsentScreen> {
  bool _agreed = false;
  bool _submitting = false;
  String? _error;

  static const String _consentBody = '''
I am the parent or legal guardian of the student named above and I request access to the live classroom video feed ("ClassView") provided by the school.

By accepting this notice, I understand and agree to the following:

1. Purpose & Viewing Hours: Live video is provided strictly for child safety and parental peace of mind during official school viewing hours only. No video is recorded or stored by this app.

2. Privacy of Other Children & Teachers: The classroom feed includes other students and school staff. I agree NOT to record, photograph, screenshot, screen-record, download, share, or post any part of the live feed on social media or messaging apps.

3. Personal Access Only: My login is strictly personal. I will not share my account or stream access with any third party.

4. Data & Audit Logging (DPDP Act): For student safety and accountability, the school logs the date, time, and duration of each viewing session linked to my parent account.

5. Revocation: The school may suspend or revoke access at any time if these terms are violated or if classroom streaming is paused. I may withdraw my consent at any time by contacting the school office.
''';

  Future<void> _acceptConsent() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await Supabase.instance.client.from('consents').insert({
        'parent_id': widget.parentId,
        'student_id': widget.studentId,
        'consent_version': AppConfig.consentVersion,
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      setState(() => _error = 'Could not save consent: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Parental Consent')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Consent for ${widget.studentName} (${widget.className})',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 12),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.grey.shade100,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: Colors.grey.shade300),
                  ),
                  child: const SingleChildScrollView(
                    child: Text(_consentBody, style: TextStyle(fontSize: 14, height: 1.5)),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(_error!, style: const TextStyle(color: Colors.red)),
                ),
              CheckboxListTile(
                value: _agreed,
                onChanged: (v) => setState(() => _agreed = v ?? false),
                controlAffinity: ListTileControlAffinity.leading,
                title: const Text(
                  'I have read and agree to the classroom live-view terms.',
                  style: TextStyle(fontSize: 14),
                ),
              ),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: (_agreed && !_submitting) ? _acceptConsent : null,
                child: _submitting
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text('Accept & Continue'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
