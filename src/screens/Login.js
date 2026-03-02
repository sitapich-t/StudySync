import { StyleSheet, Text, View, TextInput, TouchableOpacity, Alert } from 'react-native';
import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';

export default function Login({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('ข้อมูลไม่ครบ', 'กรุณากรอกอีเมลและรหัสผ่าน');
      return;
    }

    try {
      // แค่ล็อกอินสำเร็จพอแล้ว
      // App.js มี onAuthStateChanged คอยเช็คสถานะ user
      // พอ user ไม่เป็น null ก็จะเปลี่ยนไป Stack.Screen "MainTabs" ให้อัตโนมัติ
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    } catch (err) {
      if (err.code === 'auth/network-request-failed') {
        Alert.alert(
          'เข้าสู่ระบบไม่สำเร็จ',
          'เกิดข้อผิดพลาดเกี่ยวกับเครือข่าย\nกรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตและลองอีกครั้ง'
        );
      } else if (err.code === 'auth/invalid-email') {
        Alert.alert('เข้าสู่ระบบไม่สำเร็จ', 'รูปแบบอีเมลไม่ถูกต้อง');
      } else if (err.code === 'auth/user-not-found') {
        Alert.alert('เข้าสู่ระบบไม่สำเร็จ', 'ไม่พบผู้ใช้นี้ในระบบ');
      } else if (err.code === 'auth/wrong-password') {
        Alert.alert('เข้าสู่ระบบไม่สำเร็จ', 'รหัสผ่านไม่ถูกต้อง');
      } else {
        Alert.alert('เข้าสู่ระบบไม่สำเร็จ', err.message);
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Login</Text>

      <TextInput
        style={styles.input}
        placeholder="อีเมล @ku.th"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
      />

      <TextInput
        style={styles.input}
        placeholder="รหัสผ่าน"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <TouchableOpacity style={styles.loginBtn} onPress={handleLogin}>
        <Text style={styles.loginText}>เข้าสู่ระบบ</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Register')}>
        <Text style={styles.link}>ยังไม่มีบัญชี? สมัครสมาชิก</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 30,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 20,
    alignSelf: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 15,
    padding: 12,
    marginBottom: 12,
    backgroundColor: '#fffbd5',
  },
  loginBtn: {
    backgroundColor: '#f472b6',
    padding: 14,
    borderRadius: 18,
    alignItems: 'center',
    marginTop: 10,
  },
  loginText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  link: {
    marginTop: 16,
    color: '#555',
    textAlign: 'center',
  },
});
