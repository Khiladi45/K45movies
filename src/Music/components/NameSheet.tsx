import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { MU } from "../theme";

/** Asks for the name of a playlist. */
export default function NameSheet({ visible, title, initial = "", action, onClose, onDone }: { visible: boolean; title: string; initial?: string; action: string; onClose: () => void; onDone: (name: string) => void }) {
  const [name, setName] = useState(initial);
  useEffect(() => {
    if (visible) setName(initial);
  }, [visible, initial]);
  const ready = !!name.trim();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.box}>
          <Text style={styles.title}>{title}</Text>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            placeholder="Playlist name"
            placeholderTextColor={MU.muted}
            style={styles.input}
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={() => ready && onDone(name)}
          />
          <View style={styles.row}>
            <TouchableOpacity onPress={onClose} style={styles.button} accessibilityRole="button">
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onDone(name)} disabled={!ready} style={[styles.button, styles.go, !ready && { opacity: 0.4 }]} accessibilityRole="button">
              <Text style={styles.goText}>{action}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "center", padding: 28 },
  box: { backgroundColor: "#212121", borderRadius: 16, padding: 20 },
  title: { color: "#fff", fontSize: 18, fontWeight: "700" },
  input: { color: "#fff", fontSize: 17, borderBottomWidth: 1.5, borderBottomColor: "#777", paddingVertical: 10, marginTop: 14 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 22 },
  button: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
  cancel: { color: "#fff", fontWeight: "600" },
  go: { backgroundColor: "#fff" },
  goText: { color: "#000", fontWeight: "700" },
});
