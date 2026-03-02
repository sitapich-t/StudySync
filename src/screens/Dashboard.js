import { useEffect, useState, useMemo } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, Modal, TextInput, Alert } from 'react-native';
import { onValue, ref, push, remove, set } from 'firebase/database';
import { auth, db } from '../firebase';
import { Ionicons } from '@expo/vector-icons';

const THAI_MONTHS = {
  'ม.ค.': 0, 'ก.พ.': 1, 'มี.ค.': 2, 'เม.ย.': 3, 'พ.ค.': 4, 'มิ.ย.': 5,
  'ก.ค.': 6, 'ส.ค.': 7, 'ก.ย.': 8, 'ต.ค.': 9, 'พ.ย.': 10, 'ธ.ค.': 11
};

function timeToMin(t) {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// ฟังก์ชันแปลง "24 ก.พ. 2026" เป็น Date Object
function parseThaiDate(dateStr) {
  try {
    const parts = dateStr.split(' ');
    const day = parseInt(parts[0]);
    const month = THAI_MONTHS[parts[1]];
    const year = parseInt(parts[2]);
    return new Date(year, month, day);
  } catch (e) {
    return new Date(0);
  }
}

export default function Dashboard({ navigation }) {
  const [timetables, setTimetables] = useState({});
  const [exams, setExams] = useState([]);
  const [quickTasks, setQuickTasks] = useState([]);
  const [filterMode, setFilterMode] = useState('today'); // 'today', 'week', 'month'
  
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const timetableRef = ref(db, `timetables/${user.uid}`);
    const examsRef = ref(db, `exams/${user.uid}`);
    const quickTasksRef = ref(db, `quickTasks/${user.uid}`);

    const unsubTimetable = onValue(timetableRef, (snap) => setTimetables(snap.val() || {}));
    const unsubExams = onValue(examsRef, (snap) => {
      const data = snap.val() || {};
      setExams(Object.keys(data).map(key => ({ id: key, ...data[key] })));
    });
    const unsubQuickTasks = onValue(quickTasksRef, (snap) => {
      const data = snap.val() || {};
      const tasks = Object.keys(data).map(key => ({ id: key, ...data[key] }));
      tasks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setQuickTasks(tasks);
    });

    return () => {
      unsubTimetable();
      unsubExams();
      unsubQuickTasks();
    };
  }, []);

  const filteredData = useMemo(() => {
    const now = new Date();
  
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const nextMonth = (currentMonth + 1) % 12;
    const nextMonthYear = currentMonth === 11 ? currentYear + 1 : currentYear;
  
    // 1. กรองสอบ (เหมือนเดิม)
    const filteredExams = exams
      .filter(item => {
        const d = parseThaiDate(item.date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
  
        if (filterMode === 'today') {
          return d.getTime() === today.getTime();
        }
  
        if (filterMode === 'week') {
          const end = new Date(today);
          end.setDate(today.getDate() + 7);
          return d >= today && d <= end;
        }
  
        if (filterMode === 'month') {
          return d.getMonth() === nextMonth && d.getFullYear() === nextMonthYear;
        }
  
        return false;
      })
      .sort((a, b) => parseThaiDate(a.date) - parseThaiDate(b.date));
  
    // 2. หา "คาบเรียนถัดไปที่ใกล้ที่สุด" จากทุกวัน
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  
    let displayClasses = [];
  
    if (filterMode === 'today') {
      const upcomingClasses = [];
  
      dayNames.forEach((dayName, dayIndex) => {
        const classes = Object.values(timetables[dayName] || {});
  
        classes.forEach(cls => {
          const classDate = new Date(now);
  
          // คำนวณวันที่ของคาบเรียนถัดไปในปฏิทินจริง
          const diff = (dayIndex - now.getDay() + 7) % 7;
          classDate.setDate(now.getDate() + diff);
  
          const [h, m] = cls.start.split(':').map(Number);
          classDate.setHours(h, m, 0, 0);
  
          // เอาเฉพาะคาบที่ยังไม่เริ่ม
          if (classDate > now) {
            upcomingClasses.push({ ...cls, _dateTime: classDate });
          }
        });
      });
  
      upcomingClasses.sort((a, b) => a._dateTime - b._dateTime);
  
      // เอาคาบที่ใกล้ที่สุด 1 คาบ
      displayClasses = upcomingClasses.slice(0, 1);
    }
  
    return { filteredExams, displayClasses };
  }, [exams, timetables, filterMode]);

  // ฟังก์ชันจัดการ Task (เหมือนเดิม)
  const handleAddTask = async () => {
    if (!taskTitle.trim()) return Alert.alert('กรุณากรอกข้อมูล', 'กรุณากรอกชื่องาน');
    const user = auth.currentUser;
    try {
      await push(ref(db, `quickTasks/${user.uid}`), {
        title: taskTitle.trim(),
        description: taskDescription.trim() || '',
        createdAt: Date.now(),
        completed: false,
      });
      setTaskTitle(''); setTaskDescription(''); setShowTaskModal(false);
    } catch (err) { Alert.alert('Error', err.message); }
  };

  const handleToggleComplete = async (taskId, currentStatus) => {
    try { await set(ref(db, `quickTasks/${auth.currentUser.uid}/${taskId}/completed`), !currentStatus); } 
    catch (err) { Alert.alert('Error', err.message); }
  };

  const handleDeleteTask = (taskId) => {
    Alert.alert('ลบงาน', 'ต้องการลบงานนี้หรือไม่?', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบ', style: 'destructive', onPress: () => remove(ref(db, `quickTasks/${auth.currentUser.uid}/${taskId}`)) }
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={styles.container}>
        
        {/* Header & Filter Selector */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>สรุปตาราง</Text>
          <View style={styles.filterTab}>
            {['today', 'week', 'month'].map((mode) => (
              <TouchableOpacity 
                key={mode}
                style={[styles.filterItem, filterMode === mode && styles.filterActive]}
                onPress={() => setFilterMode(mode)}
              >
                <Text style={[styles.filterText, filterMode === mode && styles.filterTextActive]}>
                  {mode === 'today' ? 'วันนี้' : mode === 'week' ? '7 วัน' : 'เดือนหน้า'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Quick Tasks Section */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.quickBtn} onPress={() => setShowTaskModal(true)}>
            <Text style={styles.quickText}>＋ งานด่วน</Text>
          </TouchableOpacity>
        </View>

        {quickTasks.length > 0 && (
          <View style={styles.cardPink}>
            <Text style={styles.cardTitle}>⚡ งานด่วน</Text>
            {quickTasks.map((task) => (
              <View key={task.id} style={styles.taskItem}>
                <TouchableOpacity style={styles.taskContent} onPress={() => handleToggleComplete(task.id, task.completed)}>
                  <Text style={[styles.taskTitle, task.completed && styles.taskCompleted]}>
                    {task.completed ? '✓ ' : '○ '} {task.title}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDeleteTask(task.id)}>
                  <Ionicons name="trash-outline" size={18} color="#ff8787" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* Dynamic Class Section (เฉพาะหน้า Today) */}
        {filterMode === 'today' && filteredData.displayClasses.length > 0 && (
          <View style={styles.cardPink}>
            <Text style={styles.cardTitle}>⏰ คาบเรียนที่กำลังจะเริ่ม</Text>
            {filteredData.displayClasses.map((item, idx) => (
              <View key={idx} style={styles.itemRow}>
                <Text style={styles.bold}>{item.subject}</Text>
                <Text style={styles.gray}>🕒 {item.start} - {item.end}  📍 {item.room}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Dynamic Exams Section */}
        <View style={styles.cardPink}>
          <Text style={styles.cardTitle}>📖 การสอบ ({filterMode === 'today' ? 'วันนี้' : filterMode === 'week' ? '7 วันนี้' : 'เร็วๆ นี้'})</Text>
          {filteredData.filteredExams.length > 0 ? (
            filteredData.filteredExams.map((exam) => (
              <View key={exam.id} style={styles.itemRow}>
                <Text style={styles.bold}>{exam.subject}</Text>
                <Text style={styles.gray}>📅 {exam.date} | 🕒 {exam.start}</Text>
                <Text style={styles.gray}>📍 {exam.room}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptySmall}>ไม่มีรายการสอบในช่วงนี้</Text>
          )}
        </View>

        {/* Empty State */}
        {filteredData.filteredExams.length === 0 && filteredData.displayClasses.length === 0 && quickTasks.length === 0 && (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>ไม่มีกิจกรรมในช่วงเวลานี้ ✨</Text>
            <TouchableOpacity style={styles.ctaBtn} onPress={() => navigation.navigate('Timetable')}>
              <Text style={styles.ctaText}>ไปจัดการตาราง</Text>
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>

      {/* Modal เพิ่มงานด่วน */}
      <Modal visible={showTaskModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>เพิ่มงานด่วน</Text>
            <TextInput style={styles.input} placeholder="ชื่องาน" value={taskTitle} onChangeText={setTaskTitle} />
            <TextInput style={[styles.input, styles.textArea]} placeholder="รายละเอียด" value={taskDescription} onChangeText={setTaskDescription} multiline />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowTaskModal(false)}>
                <Text style={styles.modalCancelText}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleAddTask}>
                <Text style={styles.modalSaveText}>เพิ่ม</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 40 },
  header: { marginBottom: 20 },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 15 },
  filterTab: { flexDirection: 'row', backgroundColor: '#f0f0f0', borderRadius: 12, padding: 4 },
  filterItem: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 10 },
  filterActive: { backgroundColor: '#fff', elevation: 2 },
  filterText: { color: '#888', fontWeight: 'bold' },
  filterTextActive: { color: '#f472b6' },
  
  topBar: { alignItems: 'flex-end', marginBottom: 10 },
  quickBtn: { backgroundColor: '#ffd6eb', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  quickText: { color: '#444', fontWeight: 'bold', fontSize: 13 },

  cardPink: { backgroundColor: '#FFF0F6', borderRadius: 20, padding: 18, marginBottom: 15 },
  cardTitle: { fontSize: 14, fontWeight: 'bold', color: '#d63384', marginBottom: 12 },
  itemRow: { backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 8 },
  bold: { fontWeight: 'bold', fontSize: 15, color: '#333' },
  gray: { color: '#666', fontSize: 13, marginTop: 2 },
  emptySmall: { color: '#999', fontSize: 13, fontStyle: 'italic', textAlign: 'center' },

  taskItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 10, borderRadius: 10, marginBottom: 6 },
  taskContent: { flex: 1 },
  taskTitle: { fontSize: 14, color: '#333' },
  taskCompleted: { textDecorationLine: 'line-through', color: '#bbb' },

  emptyWrap: { marginTop: 40, alignItems: 'center' },
  emptyText: { color: '#999', marginBottom: 15 },
  ctaBtn: { backgroundColor: '#f7b5d8', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 15 },
  ctaText: { color: '#fff', fontWeight: 'bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  modal: { width: '85%', backgroundColor: '#fff', borderRadius: 20, padding: 20 },
  modalTitle: { fontWeight: 'bold', fontSize: 18, marginBottom: 15, textAlign: 'center' },
  input: { backgroundColor: '#fdf2f8', borderRadius: 12, paddingHorizontal: 12, height: 45, marginBottom: 10 },
  textArea: { height: 80, textAlignVertical: 'top', paddingTop: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 },
  modalCancelBtn: { paddingHorizontal: 20, paddingVertical: 10 },
  modalCancelText: { color: '#999', fontWeight: 'bold' },
  modalSaveBtn: { backgroundColor: '#f472b6', paddingHorizontal: 25, paddingVertical: 10, borderRadius: 12 },
  modalSaveText: { color: '#fff', fontWeight: 'bold' },
});