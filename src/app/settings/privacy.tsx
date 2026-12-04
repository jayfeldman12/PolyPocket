/**
 * Settings → Privacy policy. The text is bundled (src/lib/privacyPolicy.ts) so it reads offline;
 * the links at the bottom open the published copy and the source code in the browser.
 */
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Card, Divider, ListRow } from '@/components/ui';
import { type PolicyBlock, PRIVACY_POLICY_URL, privacyPolicy, REPO_URL } from '@/lib/privacyPolicy';
import { space, useTheme } from '@/theme';

async function open(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open that", 'No app on this device can open web links.');
  }
}

function Block({ block }: { block: PolicyBlock }) {
  if (typeof block === 'string') return <AppText>{block}</AppText>;
  return (
    <View style={{ gap: space.sm }}>
      {block.list.map((item) => (
        <View key={item} style={styles.bullet}>
          <AppText color="secondary">•</AppText>
          <AppText style={{ flex: 1 }}>{item}</AppText>
        </View>
      ))}
    </View>
  );
}

export default function PrivacyPolicyScreen() {
  const t = useTheme();
  return (
    <ScrollView style={{ backgroundColor: t.background }} contentContainerStyle={styles.content}>
      <View style={{ gap: space.sm }}>
        <AppText variant="small" color="muted">
          Effective {privacyPolicy.effective}
        </AppText>
        {privacyPolicy.intro.map((b, i) => (
          <Block key={i} block={b} />
        ))}
      </View>

      {privacyPolicy.sections.map((section) => (
        <View key={section.heading} style={{ gap: space.sm }}>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {section.heading}
          </AppText>
          {section.blocks.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </View>
      ))}

      <Card style={{ gap: 0 }}>
        <ListRow title="Read it online" subtitle="Opens in your browser" icon="url" onPress={() => open(PRIVACY_POLICY_URL)} />
        <Divider />
        <ListRow title="Source code" subtitle="Open source under the MIT License" icon="url" onPress={() => open(REPO_URL)} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 3 },
  bullet: { flexDirection: 'row', gap: space.sm },
});
