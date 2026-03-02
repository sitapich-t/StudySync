import { StyleSheet, Text, View, Image, TouchableOpacity, Alert, Modal, TextInput, ScrollView } from 'react-native';
import { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { ref, onValue, remove, update, set } from 'firebase/database';
import { signOut } from 'firebase/auth';
import * as ImagePicker from 'expo-image-picker';
import { getStorage, ref as sRef, uploadBytes, getDownloadURL } from 'firebase/storage';

export default function Profile({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editImage, setEditImage] = useState(null);
  const [editFullname, setEditFullname] = useState('');
  const [editFaculty, setEditFaculty] = useState('');
  const [editYear, setEditYear] = useState('');

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      console.log('Profile: No user found');
      return;
    }

    console.log('Profile: Loading data for user:', user.uid);
    const userRef = ref(db, `users/${user.uid}`);

    const unsubscribe = onValue(userRef, (snapshot) => {
      console.log('Profile: Snapshot received', snapshot.exists());
      if (snapshot.exists()) {
        const profileData = snapshot.val();
        console.log('Profile: Data loaded', profileData);
        setProfile(profileData);
      } else {
        console.log('Profile: No data found, setting empty object');
        // ถ้ายังไม่มีข้อมูล ให้ set เป็น empty object เพื่อให้แสดง UI
        setProfile({});
      }
    }, (error) => {
      console.error('Profile: Error loading data', error);
      Alert.alert('เกิดข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลได้: ' + error.message);
    });

    return () => unsubscribe();
  }, []);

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
      setEditImage(result.assets[0].uri);
    }
  };

  const handleEdit = () => {
    setEditImage(profile?.image || null);
    setEditFullname(profile?.fullname || '');
    setEditFaculty(profile?.faculty || '');
    setEditYear(profile?.year || '');
    setShowEditModal(true);
  };

  const handleSave = async () => {
    if (!editFullname || !editFaculty || !editYear) {
      Alert.alert('ข้อมูลไม่ครบ', 'กรุณากรอกข้อมูลให้ครบ');
      return;
    }
  
    const user = auth.currentUser;
    if (!user) return;
  
    try {
      let imageUrl = profile?.image || null;
  
      // ตรวจสอบว่ามีการเลือกรูปใหม่ (ที่เป็น file://) หรือไม่
      if (editImage && editImage.startsWith('file://')) {
        const storage = getStorage();
        const response = await fetch(editImage);
        const blob = await response.blob(); // แปลงไฟล์เป็น Blob เพื่ออัปโหลด
        
        const imageRef = sRef(storage, `profiles/${user.uid}`);
        await uploadBytes(imageRef, blob);
        imageUrl = await getDownloadURL(imageRef); // ได้ลิงก์ https:// มาแล้ว!
      }
  
      const userData = {
        fullname: editFullname.trim(),
        faculty: editFaculty.trim(),
        year: editYear.trim(),
        email: user.email,
        image: imageUrl, // ใช้ URL ใหม่ที่ได้จาก Storage
        createdAt: profile?.createdAt || Date.now(),
      };
  
      await set(ref(db, `users/${user.uid}`), userData);
      Alert.alert('สำเร็จ', 'บันทึกข้อมูลเรียบร้อยแล้ว ✨');
      setShowEditModal(false);
    } catch (err) {
      console.error(err);
      Alert.alert('เกิดข้อผิดพลาด', 'ไม่สามารถบันทึกรูปภาพได้: ' + err.message);
    }
  };
  const handleDeleteAll = () => {
    Alert.alert(
      'ยืนยันการลบข้อมูล',
      'การลบจะลบข้อมูลทั้งหมดของคุณ รวมถึง:\n• ตารางเรียน\n• ตารางสอบ\n• งานด่วน\n• กิจกรรมทั้งหมด\n\n(ข้อมูลส่วนตัวของคุณจะไม่ถูกลบ)',
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบข้อมูลกิจกรรม', // เปลี่ยนชื่อปุ่มให้ชัดเจน
          style: 'destructive',
          onPress: async () => {
            const user = auth.currentUser;
            if (!user) return;

            try {
              // ลบเฉพาะข้อมูลกิจกรรมต่างๆ ตาม Path ที่ระบุ
              // ไม่ต้องใส่ remove(ref(db, `users/${user.uid}`)) เพราะนั่นคือข้อมูลส่วนตัว
              await Promise.all([
                remove(ref(db, `timetables/${user.uid}`)),
                remove(ref(db, `exams/${user.uid}`)),
                remove(ref(db, `quickTasks/${user.uid}`)),
                // หากมี path กิจกรรมอื่นๆ ให้เพิ่มที่นี่
              ]);
              
              // *** สำคัญ: เอา setProfile({}); ออก ***
              // เพราะเราไม่ได้ลบโปรไฟล์ เราจึงไม่ต้องเคลียร์ state ของโปรไฟล์
              
              Alert.alert('ลบข้อมูลสำเร็จ', 'ลบตารางเรียน ตารางสอบ และงานด่วนเรียบร้อยแล้ว');
            } catch (err) {
              Alert.alert('เกิดข้อผิดพลาด', err.message);
            }
          },
        },
      ]
    );
  };

  if (profile === null) {
    return (
      <View style={styles.center}>
        <Text>กำลังโหลดข้อมูล...</Text>
      </View>
    );
  }

  // Debug: แสดงข้อมูลที่ได้มา
  console.log('Profile render - profile state:', profile);
  console.log('Profile render - fullname:', profile?.fullname);
  console.log('Profile render - faculty:', profile?.faculty);
  console.log('Profile render - year:', profile?.year);

  return (
    <View style={styles.container}>
      {/* Avatar */}
      <View style={styles.avatarWrap}>
        <Image
          source={{
            uri:
              profile?.image ||
              'https://cdn-icons-png.flaticon.com/512/149/149071.png',
          }}
          style={styles.avatar}
        />
      </View>

      {/* Profile Card */}
      <View style={styles.card}>
        <Text style={styles.label}>ชื่อ - นามสกุล</Text>
        <View style={styles.box}>
          <Text style={!profile?.fullname && styles.emptyText}>
            {profile?.fullname || 'ยังไม่มีข้อมูล'}
          </Text>
        </View>

        <Text style={styles.label}>คณะ/สาขา</Text>
        <View style={styles.box}>
          <Text style={!profile?.faculty && styles.emptyText}>
            {profile?.faculty || 'ยังไม่มีข้อมูล'}
          </Text>
        </View>

        <Text style={styles.label}>ชั้นปี</Text>
        <View style={styles.box}>
          <Text style={!profile?.year && styles.emptyText}>
            {profile?.year || 'ยังไม่มีข้อมูล'}
          </Text>
        </View>
      </View>

      {/* Edit */}
      <TouchableOpacity style={styles.editBtn} onPress={handleEdit}>
        <Text>✏️ แก้ไขข้อมูล</Text>
      </TouchableOpacity>

      {/* Edit Modal */}
      <Modal visible={showEditModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={styles.modal}>
              <Text style={styles.modalTitle}>แก้ไขข้อมูลส่วนตัว</Text>

              {/* Avatar */}
              <TouchableOpacity style={styles.avatarWrapModal} onPress={pickImage}>
                {editImage ? (
                  <Image source={{ uri: editImage }} style={styles.avatarModal} />
                ) : (
                  <Text style={styles.camera}>📸</Text>
                )}
              </TouchableOpacity>

              <TextInput
                style={styles.input}
                placeholder="ชื่อ - นามสกุล"
                value={editFullname}
                onChangeText={setEditFullname}
              />

              <TextInput
                style={styles.input}
                placeholder="คณะ/สาขา"
                value={editFaculty}
                onChangeText={setEditFaculty}
              />

              <TextInput
                style={styles.input}
                placeholder="ชั้นปี"
                value={editYear}
                onChangeText={setEditYear}
                keyboardType="numeric"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setShowEditModal(false)}
                >
                  <Text style={styles.modalCancelText}>ยกเลิก</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSave}>
                  <Text style={styles.modalSaveText}>บันทึก</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Danger Zone */}
      <View style={styles.dangerZone}>
        <Text style={styles.dangerTitle}>⚠️ DANGER ZONE</Text>
        <Text style={styles.dangerDesc}>
          การล้างข้อมูลจะลบข้อมูลทั้งหมด รวมถึงตารางเรียน ตารางสอบ และกิจกรรมทั้งหมด
        </Text>

        <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteAll}>
          <Text style={styles.deleteText}>ลบข้อมูลทั้งหมด</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={{ marginTop: 20 }} onPress={() => signOut(auth)}>
        <Text style={{ color: 'red' }}>ออกจากระบบ</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyProfileContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  emptyProfileTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2d3436',
    marginBottom: 16,
    textAlign: 'center',
  },
  emptyProfileText: {
    fontSize: 15,
    color: '#636e72',
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 24,
  },
  fillProfileBtn: {
    backgroundColor: '#f472b6',
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#f472b6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  fillProfileBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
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
  box: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyText: {
    color: '#999',
    fontStyle: 'italic',
  },
  editBtn: {
    backgroundColor: '#c7ddff',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 12,
  },
  dangerZone: {
    width: '85%',
    borderWidth: 2,
    borderColor: 'red',
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
  },
  dangerTitle: {
    color: 'red',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  dangerDesc: {
    fontSize: 12,
    color: '#444',
    marginBottom: 10,
  },
  deleteBtn: {
    backgroundColor: 'red',
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modal: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
  },
  modalTitle: {
    fontWeight: 'bold',
    fontSize: 18,
    marginBottom: 16,
    textAlign: 'center',
  },
  avatarWrapModal: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: '#ffb3d9',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    alignSelf: 'center',
  },
  avatarModal: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  camera: {
    fontSize: 24,
  },
  input: {
    backgroundColor: '#ffe4f1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 10,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 12,
  },
  modalCancelBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#e0e0e0',
  },
  modalCancelText: {
    color: '#555',
    fontWeight: 'bold',
  },
  modalSaveBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#f472b6',
  },
  modalSaveText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
