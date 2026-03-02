import { StyleSheet, Text, View, TextInput, TouchableOpacity, Alert, Image } from 'react-native';
import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { ref, set } from 'firebase/database';
import { auth, db } from '../firebase';

export default function Register({ navigation }) {
  const [image, setImage] = useState(null);
  const [fullname, setFullname] = useState('');
  const [faculty, setFaculty] = useState('');
  const [year, setYear] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmedPassword, setConfirmedPassword] = useState('');

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'กรุณาอนุญาตให้เข้าถึงรูปภาพก่อน');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    const emailTrimmed = email.trim().toLowerCase();
    const kuEmailRegex = /^[A-Za-z0-9._%+-]+@ku\.th$/;

    if (!fullname || !faculty || !year || !email || !password || !confirmedPassword) {
      Alert.alert('ข้อมูลไม่ครบ', 'กรุณากรอกข้อมูลให้ครบ');
      return;
    }

    if (!kuEmailRegex.test(emailTrimmed)) {
      Alert.alert('อีเมลไม่ถูกต้อง', 'ใช้ได้เฉพาะ @ku.th');
      return;
    }

    if (password.length < 6) {
      Alert.alert('รหัสผ่านสั้นเกินไป', 'อย่างน้อย 6 ตัว');
      return;
    }

    if (password !== confirmedPassword) {
      Alert.alert('รหัสผ่านไม่ตรงกัน', 'กรุณากรอกให้ตรงกัน');
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
      const uid = userCredential.user.uid;

      await set(ref(db, `users/${uid}`), {
        fullname,
        faculty,
        year,
        email: emailTrimmed,
        image,
        createdAt: Date.now(),
      });

      Alert.alert('สำเร็จ', 'สมัครสมาชิกเรียบร้อยแล้ว 🎉');
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        Alert.alert(
          'อีเมลนี้เคยสมัครแล้ว',
          'ต้องการไปหน้าเข้าสู่ระบบไหม?',
          [
            { text: 'ยกเลิก', style: 'cancel' },
            { 
              text: 'ไปหน้า Login', 
              onPress: () => navigation.replace('Login') 
            },
          ]
        );
      } else if (error.code === 'auth/network-request-failed') {
        Alert.alert(
          'สมัครไม่สำเร็จ',
          'เกิดข้อผิดพลาดเกี่ยวกับเครือข่าย\nกรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตและลองอีกครั้ง'
        );
      } else {
        Alert.alert('สมัครไม่สำเร็จ', error.message);
      }
    }
  };

  return (
    <View style={styles.container}>
      {/* Avatar */}
      <TouchableOpacity style={styles.avatarWrap} onPress={pickImage}>
        {image ? (
          <Image source={{ uri: image }} style={styles.avatar} />
        ) : (
          <Text style={styles.camera}>📸</Text>
        )}
      </TouchableOpacity>

      {/* Card Form */}
      <View style={styles.card}>
        <Text style={styles.label}>ชื่อ - นามสกุล</Text>
        <TextInput style={styles.input} value={fullname} onChangeText={setFullname} />

        <Text style={styles.label}>คณะ/สาขา</Text>
        <TextInput style={styles.input} value={faculty} onChangeText={setFaculty} />

        <Text style={styles.label}>ชั้นปี</Text>
        <TextInput style={styles.input} value={year} onChangeText={setYear} keyboardType="numeric" />

        <Text style={styles.label}>อีเมล</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.label}>รหัสผ่าน</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry />

        <Text style={styles.label}>ยืนยันรหัสผ่าน</Text>
        <TextInput
          style={styles.input}
          value={confirmedPassword}
          onChangeText={setConfirmedPassword}
          secureTextEntry
        />
      </View>

      {/* Submit */}
      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
        <Text style={styles.submitText}>บันทึกข้อมูล</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    paddingTop: 60,
  },
  avatarWrap: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: '#ffb3d9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 116,
    height: 116,
    borderRadius: 58,
  },
  camera: {
    fontSize: 28,
  },
  card: {
    width: '85%',
    backgroundColor: '#ffe4f1',
    borderRadius: 20,
    padding: 20,
  },
  label: {
    fontSize: 13,
    marginBottom: 4,
    color: '#555',
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 10,
  },
  submitBtn: {
    backgroundColor: '#f7b5d8',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 14,
    marginTop: 20,
  },
  submitText: {
    fontWeight: 'bold',
  },
});
