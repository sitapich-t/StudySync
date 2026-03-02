import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal, TextInput, Alert, SafeAreaView } from 'react-native';
import { ref, onValue, push, remove } from 'firebase/database';
import { auth, db } from '../firebase';
import { Ionicons } from '@expo/vector-icons';
import DateTimePickerModal from "react-native-modal-datetime-picker";

export default function Planner() {
  const [activeTab, setActiveTab] = useState('กิจกรรม');
  const [activities, setActivities] = useState({});
  const [studyPlans, setStudyPlans] = useState({});
  const [timetables, setTimetables] = useState({}); 
  const [exams, setExams] = useState({});

  // Form States
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(''); 
  const [location, setLocation] = useState(''); 
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  // Picker States
  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState('date');
  const [targetField, setTargetField] = useState('');

  useEffect(() => {
    const uid = auth.currentUser.uid;
    const actRef = ref(db, `activities/${uid}`);
    const planRef = ref(db, `studyPlans/${uid}`);
    const timeRef = ref(db, `timetables/${uid}`);
    const examRef = ref(db, `exams/${uid}`);

    const unsubAct = onValue(actRef, (snap) => setActivities(snap.val() || {}));
    const unsubPlan = onValue(planRef, (snap) => setStudyPlans(snap.val() || {}));
    const unsubTime = onValue(timeRef, (snap) => setTimetables(snap.val() || {}));
    const unsubExam = onValue(examRef, (snap) => setExams(snap.val() || {}));

    return () => { unsubAct(); unsubPlan(); unsubTime(); unsubExam(); };
  }, []);

  // แปลง "HH:mm" เป็นนาที (เช่น "09:30" -> 570)
  const timeToMinutes = (timeStr) => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // ตรวจสอบว่าช่วงเวลา (S1-E1) ทับกับ (S2-E2) หรือไม่
  const isOverlapping = (newStart, newEnd, existStart, existEnd) => {
    const s1 = timeToMinutes(newStart);
    const e1 = timeToMinutes(newEnd);
    const s2 = timeToMinutes(existStart);
    const e2 = timeToMinutes(existEnd);

    // สูตร: ถ้าเวลาเริ่มอันใหม่ น้อยกว่าเวลาจบอันเก่า และ เวลาจบอันใหม่ มากกว่าเวลาเริ่มอันเก่า = ทับกัน
    return s1 < e2 && e1 > s2;
  };

  const getDayName = (dateStr) => {
    const months = {
      'ม.ค.': 0, 'ก.พ.': 1, 'มี.ค.': 2, 'เม.ย.': 3, 'พ.ค.': 4, 'มิ.ย.': 5,
      'ก.ค.': 6, 'ส.ค.': 7, 'ก.ย.': 8, 'ต.ค.': 9, 'พ.ย.': 10, 'ธ.ค.': 11
    };
    const parts = dateStr.split(' ');
    const day = parseInt(parts[0]);
    const month = months[parts[1]];
    const year = parseInt(parts[2]); // ไม่ต้อง -543 เพราะใน DB เป็น 2026 (ค.ศ.) อยู่แล้ว
    
    const dateObj = new Date(year, month, day);
    const dayNames = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
    return dayNames[dateObj.getDay()];
  };

  const openPicker = (mode, field) => {
    setPickerMode(mode);
    setTargetField(field);
    setShowPicker(true);
  };

  const handlePickerConfirm = (selectedDate) => {
    setShowPicker(false);
    if (pickerMode === 'date') {
      const formattedDate = selectedDate.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
      setDate(formattedDate);
    } else {
      const formattedTime = selectedDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      if (targetField === 'start') setStart(formattedTime);
      else setEnd(formattedTime);
    }
  };

  const resetForm = () => {
    setTitle(''); setSubject(''); setLocation(''); setDate(''); setStart(''); setEnd('');
    setShowModal(false);
  };

  const handleSave = async () => {
    // 1. ตรวจสอบว่ากรอกข้อมูลพื้นฐานครบถ้วนหรือไม่
    if (!title || !date || !start || !end) {
      Alert.alert('ข้อมูลไม่ครบ', 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }

    // ตรวจสอบเบื้องต้น: เวลาจบต้องไม่ก่อนเวลาเริ่ม
    if (timeToMinutes(end) <= timeToMinutes(start)) {
      Alert.alert('เวลาไม่ถูกต้อง', 'เวลาจบต้องอยู่หลังเวลาเริ่มต้น');
      return;
    }

    const uid = auth.currentUser.uid;

    // 2. ตรวจสอบการทับซ้อนกับ "กิจกรรม" และ "แผนการเรียน" (เช็คจากวันที่ตรงกัน)
    // รวบรวมข้อมูลทั้งกิจกรรมและแผนการเรียนมาเช็คพร้อมกัน
    const allExistingItems = [
      ...Object.values(activities),
      ...Object.values(studyPlans)
    ];

    const overlapItem = allExistingItems.find(item => 
      item.date === date && isOverlapping(start, end, item.start, item.end)
    );

    if (overlapItem) {
      Alert.alert(
        'เวลาทับซ้อนกัน',
        `ไม่สามารถเพิ่มได้เนื่องจากทับกับ:\n"${overlapItem.title || overlapItem.subject}"\nช่วงเวลา ${overlapItem.start} - ${overlapItem.end} น.`
      );
      return;
    }

    // 3. ตรวจสอบการทับซ้อนกับ "ตารางเรียน" (เช็คตามวันในสัปดาห์)
    const dayNameInThai = getDayName(date); // เช่น "จันทร์"
    const dayMapEng = {
      'อาทิตย์': 'sunday',
      'จันทร์': 'monday',
      'อังคาร': 'tuesday',
      'พุธ': 'wednesday',
      'พฤหัสบดี': 'thursday',
      'ศุกร์': 'friday',
      'เสาร์': 'saturday'
    };
    const dayKey = dayMapEng[dayNameInThai];

    // ตรวจสอบว่าในวันนั้น (เช่น monday) มีเรียนหรือไม่
    if (timetables && timetables[dayKey]) {
      const dayClasses = Object.values(timetables[dayKey]);
      const overlapClass = dayClasses.find(cls => 
        isOverlapping(start, end, cls.start, cls.end)
      );

      if (overlapClass) {
        Alert.alert(
          'เวลาทับซ้อนกับตารางเรียน',
          `ไม่สามารถเพิ่มได้เนื่องจากตรงกับวิชา:\n"${overlapClass.subject}"\nเวลาเรียน: ${overlapClass.start} - ${overlapClass.end} น.\n(วันที่ ${date} คือวัน${dayNameInThai})`
        );
        return;
      }
    }

    // 4. หากผ่านการตรวจสอบทุกข้อ ให้ทำการบันทึกลง Firebase
    const path = activeTab === 'กิจกรรม' ? 'activities' : 'studyPlans';
    const payload = activeTab === 'กิจกรรม' 
      ? { 
          title: title.trim(), 
          date, 
          start, 
          end, 
          location: location.trim(), 
          createdAt: Date.now() 
        }
      : { 
          subject: title.trim(), 
          topic: subject.trim(), 
          date, 
          start, 
          end, 
          createdAt: Date.now() 
        };

    try {
      await push(ref(db, `${path}/${uid}`), payload);
      resetForm(); // ล้างค่าใน Form และปิด Modal
      // Alert.alert('สำเร็จ', `เพิ่ม${activeTab}เรียบร้อยแล้ว`); // ใส่หรือไม่ใส่ก็ได้ตามชอบ
    } catch (err) {
      Alert.alert('เกิดข้อผิดพลาด', 'ไม่สามารถบันทึกข้อมูลได้: ' + err.message);
    }
  };

  const handleDelete = (id) => {
    const path = activeTab === 'กิจกรรม' ? 'activities' : 'studyPlans';
    Alert.alert('ยืนยันการลบ', 'ลบรายการนี้ใช่หรือไม่?', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบ', style: 'destructive', onPress: () => remove(ref(db, `${path}/${auth.currentUser.uid}/${id}`)) }
    ]);
  };

  const renderItem = (id, item) => (
    <View key={id} style={styles.singleCard}>
      <View style={{ flex: 1 }}>
        <Text style={styles.itemName}>{activeTab === 'กิจกรรม' ? item.title : item.subject}</Text>
        {activeTab === 'แผนการเรียน' && item.topic ? <Text style={styles.itemTopic}>{item.topic}</Text> : null}
        
        <Text style={styles.itemSub}>🕒 {item.date} {item.start} - {item.end}</Text>
        {item.location ? <Text style={styles.itemSub}>📍 {item.location}</Text> : null}
      </View>

      <TouchableOpacity onPress={() => handleDelete(id)} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={20} color="#ff8787" />
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.filterTab}>
        <TouchableOpacity
          style={[styles.filterItem, activeTab === 'กิจกรรม' && styles.filterActive]}
          onPress={() => setActiveTab('กิจกรรม')}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, activeTab === 'กิจกรรม' && styles.filterTextActive]}>
            กิจกรรม
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterItem, activeTab === 'แผนการเรียน' && styles.filterActive]}
          onPress={() => setActiveTab('แผนการเรียน')}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, activeTab === 'แผนการเรียน' && styles.filterTextActive]}>
            แผนการเรียน
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {activeTab === 'กิจกรรม' 
          ? Object.keys(activities).map(key => renderItem(key, activities[key]))
          : Object.keys(studyPlans).map(key => renderItem(key, studyPlans[key]))}

        <TouchableOpacity style={styles.addBtnDashed} onPress={() => setShowModal(true)}>
          <Text style={styles.addBtnText}>＋ เพิ่ม{activeTab}</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Modal เพิ่มข้อมูล */}
      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>เพิ่ม{activeTab}</Text>

            <TextInput style={styles.input} placeholder={activeTab === 'กิจกรรม' ? "ชื่อกิจกรรม" : "ชื่อวิชา"} value={title} onChangeText={setTitle} />
            {activeTab === 'แผนการเรียน' && <TextInput style={styles.input} placeholder="หัวข้อที่จะทบทวน" value={subject} onChangeText={setSubject} />}
            
            <TouchableOpacity style={styles.input} onPress={() => openPicker('date', 'date')}>
              <Text style={{ color: date ? '#000' : '#999' }}>{date || 'วันที่'}</Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={[styles.input, { flex: 1 }]} onPress={() => openPicker('time', 'start')}>
                <Text style={{ color: start ? '#000' : '#999' }}>{start || 'เวลาเริ่ม'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.input, { flex: 1 }]} onPress={() => openPicker('time', 'end')}>
                <Text style={{ color: end ? '#000' : '#999' }}>{end || 'เวลาจบ'}</Text>
              </TouchableOpacity>
            </View>

            {activeTab === 'กิจกรรม' && <TextInput style={styles.input} placeholder="สถานที่" value={location} onChangeText={setLocation} />}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={resetForm}><Text>ยกเลิก</Text></TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSave}><Text style={styles.modalSaveText}>เพิ่ม</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <DateTimePickerModal
        isVisible={showPicker}
        mode={pickerMode}
        onConfirm={handlePickerConfirm}
        onCancel={() => setShowPicker(false)}
        locale="th-TH"
        is24Hour={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa', paddingTop: 55, paddingHorizontal: 16, paddingBottom: 20 },
  tabs: { flexDirection: 'row', padding: 20, gap: 8, paddingTop: 60 },
  tab: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#f1f3f5' },
  tabActive: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#ffd6eb' },
  tabText: { color: '#868e96', fontWeight: '600' },
  tabActiveText: { color: '#c2255c', fontWeight: 'bold' },
  scroll: { paddingHorizontal: 16, paddingBottom: 40 },
  
  singleCard: { 
    backgroundColor: '#fff0f9', 
    borderRadius: 15,  
    padding: 16,
    marginBottom: 12, 
    flexDirection: 'row', 
    // alignItems: 'center',
    // justifyContent: 'space-between',
    width: '100%'
  },
  itemName: { fontSize: 18, fontWeight: 'bold', color: '#000' },
  itemTopic: { fontSize: 14, color: '#333', marginVertical: 2 },
  itemSub: { fontSize: 13, color: '#555', marginTop: 2 },
  deleteBtn: { padding: 5 },

  addBtnDashed: { borderStyle: 'dashed', borderWidth: 1, borderColor: '#ced4da', borderRadius: 15, height: 100, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f9fa', marginTop: 5, width: '100%' },
  addBtnText: { color: '#868e96', fontSize: 16, fontWeight: '500', textAlign: 'center' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modal: { width: '90%', backgroundColor: '#fff', borderRadius: 24, padding: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  input: { backgroundColor: '#ffe4f1', borderRadius: 12, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: '#ffd6eb' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 15, marginTop: 15 },
  modalCancelBtn: { padding: 12 },
  modalSaveBtn: { backgroundColor: '#f472b6', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 12 },
  modalSaveText: { color: '#fff', fontWeight: 'bold' },
  filterTab: {
    flexDirection: 'row',
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    padding: 4,
    alignItems: 'center',
    marginBottom: 12,
  },
  
  filterItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  
  filterActive: {
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  
  filterText: {
    color: '#888',
    fontWeight: 'bold',
    fontSize: 14,
  },
  
  filterTextActive: {
    color: '#f472b6', // ชมพูฟีลเดียวกับ Dashboard
  },
  
  addBtnInline: {
    marginLeft: 6,
    backgroundColor: '#ffd6eb',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  
  addBtnInlineText: {
    color: '#c2255c',
    fontWeight: 'bold',
    fontSize: 13,
  },
});