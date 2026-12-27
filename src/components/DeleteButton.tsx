import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Note } from './ui';

export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.row}>
        {confirming ? (
          <>
            <Button label="Keep" onPress={() => setConfirming(false)} />
            <Button kind="danger" label="Delete for good" onPress={() => onDelete().catch(() => setFailed(true))} />
          </>
        ) : (
          <Button kind="danger" label={`Delete ${what}`} onPress={() => setConfirming(true)} />
        )}
      </View>
      {failed && <Note error>{`That ${what} wasn’t deleted. Try again.`}</Note>}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 10 } });
