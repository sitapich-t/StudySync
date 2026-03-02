import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal, TextInput, Alert } from 'react-native';
import { ref, onValue, push, remove, set } from 'firebase/database';
import { auth, db } from '../firebase';
import DateTimePickerModal from "react-native-modal-datetime-picker";

// สร้างตัวเลือกเวลา (08:00 - 20:00 ทุก 30 นาที)
const TIME_OPTIONS = [];
for (let hour = 8; hour <= 20; hour++) {
  TIME_OPTIONS.push(`${hour.toString().padStart(2, '0')}:00`);
  if (hour < 20) {
    TIME_OPTIONS.push(`${hour.toString().padStart(2, '0')}:30`);
  }
}

const DAYS = [
  { key: 'monday', label: 'จันทร์', color: '#fff9b1' },
  { key: 'tuesday', label: 'อังคาร', color: '#ffd9f2' },
  { key: 'wednesday', label: 'พุธ', color: '#e4ffd9' },
  { key: 'thursday', label: 'พฤหัสบดี', color: '#ffe0c2' },
  { key: 'friday', label: 'ศุกร์', color: '#d9f6ff' },
];

export default function Timetable() {
  const [activeTab, setActiveTab] = useState('เรียน'); // เพิ่ม State นี้เพื่อสลับแท็บ
  const [examData, setExamData] = useState({});

  const [data, setData] = useState({});
  const [showModal, setShowModal] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);

  const [day, setDay] = useState('monday');
  const [subject, setSubject] = useState('');
  const [code, setCode] = useState('');
  const [room, setRoom] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');

  const [editingExamId, setEditingExamId] = useState(null);
  const [showEditExamModal, setShowEditExamModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [examSubject, setExamSubject] = useState('');
  const [examCode, setExamCode] = useState('');
  const [examRoom, setExamRoom] = useState('');
  const [examDate, setExamDate] = useState('');
  const [examStart, setExamStart] = useState('');
  const [examEnd, setExamEnd] = useState('');
  const [examNote, setExamNote] = useState('');

  // State สำหรับ dropdown
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  // State สำหรับแก้ไข
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editingDay, setEditingDay] = useState('');
  const [editingId, setEditingId] = useState('');

  useEffect(() => {
    const uid = auth.currentUser.uid;
    const timetableRef = ref(db, `timetables/${uid}`);
    const examsRef = ref(db, `exams/${uid}`); // อ้างอิง Path ของตารางสอบ

    const unsubTimetable = onValue(timetableRef, (snap) => {
      setData(snap.val() || {});
    });

    const unsubExams = onValue(examsRef, (snap) => {
      setExamData(snap.val() || {});
    });

    return () => {
      unsubTimetable();
      unsubExams();
    };
  }, []);

  // ฟังก์ชันแปลงเวลาเป็นนาที
  const timeToMinutes = (timeStr) => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // ฟังก์ชันเช็คว่าเวลาชนกันหรือไม่
  const checkTimeConflict = (newStart, newEnd, existingStart, existingEnd) => {
    const newStartMin = timeToMinutes(newStart);
    const newEndMin = timeToMinutes(newEnd);
    const existingStartMin = timeToMinutes(existingStart);
    const existingEndMin = timeToMinutes(existingEnd);

    // เช็คว่าเวลาใหม่ชนกับเวลาที่มีอยู่หรือไม่
    // ชนกันถ้า:
    // 1. เวลาเริ่มต้นใหม่อยู่ระหว่างเวลาเริ่มต้นและเวลาจบของวิชาเดิม
    // 2. เวลาจบใหม่อยู่ระหว่างเวลาเริ่มต้นและเวลาจบของวิชาเดิม
    // 3. เวลาใหม่ครอบคลุมวิชาเดิมทั้งหมด
    return (
      (newStartMin >= existingStartMin && newStartMin < existingEndMin) ||
      (newEndMin > existingStartMin && newEndMin <= existingEndMin) ||
      (newStartMin <= existingStartMin && newEndMin >= existingEndMin)
    );
  };

  const handleAdd = async () => {
    // 1. เช็คว่ากรอกข้อมูลครบไหม
    if (!subject || !code || !room || !start || !end) {
      Alert.alert('กรอกข้อมูลไม่ครบ', 'กรุณาระบุข้อมูลวิชาเรียนให้ครบถ้วน');
      return;
    }

    // 2. เช็คว่าเวลาจบต้องมากกว่าเวลาเริ่ม
    const startMin = timeToMinutes(start);
    const endMin = timeToMinutes(end);
    if (endMin <= startMin) {
      Alert.alert('เวลาไม่ถูกต้อง', 'เวลาจบต้องมากกว่าเวลาเริ่มต้น');
      return;
    }

    // 3. --- ส่วนสำคัญ: เช็คการทับซ้อน (Time Overlap) ---
    const dayData = data?.[day] || {}; // ดึงข้อมูลวิชาทั้งหมดในวันที่เลือก
    const existingClasses = Object.values(dayData);

    for (const existingClass of existingClasses) {
      // ใช้ฟังก์ชันเช็คการชนกันของเวลา
      const isOverlap = checkTimeConflict(start, end, existingClass.start, existingClass.end);
      
      if (isOverlap) {
        Alert.alert(
          'เวลาทับซ้อนกัน!',
          `ไม่สามารถเพิ่มได้เนื่องจากทับกับวิชา:\n"${existingClass.subject}"\nเวลา (${existingClass.start} - ${existingClass.end})`
        );
        return; // หยุดการทำงานทันที ไม่ให้บันทึกลง Firebase
      }
    }

    const resetExamForm = () => {
      setExamSubject('');
      setExamCode('');
      setExamRoom('');
      setExamDate('');
      setExamStart('');
      setExamEnd('');
      setExamNote('');
    };

    // 4. ถ้าผ่านทุกเงื่อนไข ให้บันทึกลง Firebase
    const uid = auth.currentUser.uid;
    try {
      await push(ref(db, `timetables/${uid}/${day}`), {
        subject,
        code,
        room,
        start,
        end,
      });
      
      setSubject('');
      setCode('');
      setRoom('');
      setStart('');
      setEnd('');
      setDay('monday');
      setShowModal(false);
      resetExamForm();
      setShowModal(false);
      Alert.alert('สำเร็จ', 'เพิ่มวิชาเรียนเรียบร้อยแล้ว ✨');
    } catch (err) {
      Alert.alert('เกิดข้อผิดพลาด', err.message);
    }
  };

  const handleAddExam = async () => {
    if (!examSubject || !examCode || !examRoom || !examDate || !examStart || !examEnd) {
      Alert.alert('ข้อมูลไม่ครบ', 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
      return;
    }
  
    const uid = auth.currentUser.uid;
    try {
      await push(ref(db, `exams/${uid}`), {
        subject: examSubject,
        code: examCode,
        room: examRoom,
        date: examDate,
        start: examStart,
        end: examEnd,
        note: examNote,
        createdAt: Date.now(),
      });
  
      // ล้างข้อมูลหลังบันทึกสำเร็จ
      setExamSubject('');
      setExamCode('');
      setExamRoom('');
      setExamDate('');
      setExamStart('');
      setExamEnd('');
      setExamNote('');
      setShowExamModal(false);
      Alert.alert('สำเร็จ', 'เพิ่มรายการสอบเรียบร้อยแล้ว ✨');
    } catch (err) {
      Alert.alert('เกิดข้อผิดพลาด', err.message);
    }
  };

  const handleUpdate = async () => {
    if (!subject || !code || !room || !start || !end) {
      Alert.alert('กรอกข้อมูลไม่ครบ');
      return;
    }

    // เช็คว่าเวลาจบต้องมากกว่าเวลาเริ่มต้น
    if (timeToMinutes(end) <= timeToMinutes(start)) {
      Alert.alert('เวลาไม่ถูกต้อง', 'เวลาจบต้องมากกว่าเวลาเริ่มต้น');
      return;
    }

    const uid = auth.currentUser.uid;
    
    // ถ้าวันเปลี่ยน ให้เช็คกับวันใหม่
    const checkDay = editingDay !== day ? day : editingDay;
    const dayData = data?.[checkDay] || {};
    const existingClasses = Object.keys(dayData)
      .map(key => ({ id: key, ...dayData[key] }))
      .filter(cls => cls.id !== editingId); // ไม่ต้องเช็คกับวิชาที่กำลังแก้ไข

    // เช็คว่าเวลาชนกับวิชาอื่นหรือไม่
    for (const existingClass of existingClasses) {
      if (checkTimeConflict(start, end, existingClass.start, existingClass.end)) {
        Alert.alert(
          'เวลาชนกัน',
          `เวลาชนกับวิชา "${existingClass.subject}" (${existingClass.start} - ${existingClass.end})\nกรุณาเลือกเวลาใหม่`
        );
        return;
      }
    }
    
    // ถ้าวันเปลี่ยน ให้ลบของเก่าและเพิ่มใหม่
    if (editingDay !== day) {
      await remove(ref(db, `timetables/${uid}/${editingDay}/${editingId}`));
      await push(ref(db, `timetables/${uid}/${day}`), {
        subject,
        code,
        room,
        start,
        end,
      });
    } else {
      // อัปเดตข้อมูลเดิม
      await set(ref(db, `timetables/${uid}/${day}/${editingId}`), {
        subject,
        code,
        room,
        start,
        end,
      });
    }

    setSubject('');
    setCode('');
    setRoom('');
    setStart('');
    setEnd('');
    setDay('monday');
    setEditingItem(null);
    setEditingDay('');
    setEditingId('');
    setShowEditModal(false);
  };

  const handleUpdateExam = async () => {
    if (!examSubject || !examCode || !examRoom || !examDate || !examStart || !examEnd) {
      Alert.alert('ข้อมูลไม่ครบ');
      return;
    }
  
    const uid = auth.currentUser.uid;
    try {
      await set(ref(db, `exams/${uid}/${editingExamId}`), {
        subject: examSubject,
        code: examCode,
        room: examRoom,
        date: examDate,
        start: examStart,
        end: examEnd,
        note: examNote,
        updatedAt: Date.now(),
      });
  
      setShowEditExamModal(false);
      setEditingExamId(null);
      Alert.alert('สำเร็จ', 'อัปเดตข้อมูลการสอบแล้ว ✨');
    } catch (err) {
      Alert.alert('เกิดข้อผิดพลาด', err.message);
    }
  };

  const handleDelete = (itemId, dayKey, subjectName, subjectCode) => {
    Alert.alert(
      'ยืนยันการลบ',
      `ต้องการลบวิชา "${subjectName}" หรือไม่?\n(รายการสอบของวิชานี้จะถูกลบไปด้วย)`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบ',
          style: 'destructive',
          onPress: async () => {
            const uid = auth.currentUser.uid;
            try {
              // 1. ลบวิชาในตารางเรียน
              await remove(ref(db, `timetables/${uid}/${dayKey}/${itemId}`));
  
              // 2. ค้นหาและลบวิชาเดียวกันในตารางสอบ (อ้างอิงจากรหัสวิชา)
              if (examData) {
                const examIdToDelete = Object.keys(examData).find(
                  key => examData[key].code === subjectCode
                );
                if (examIdToDelete) {
                  await remove(ref(db, `exams/${uid}/${examIdToDelete}`));
                }
              }
              Alert.alert('สำเร็จ', 'ลบข้อมูลเรียบร้อยแล้ว');
            } catch (err) {
              Alert.alert('เกิดข้อผิดพลาด', err.message);
            }
          },
        },
      ]
    );
  };

  const handleDeleteExam = (examId, subjectName) => {
    Alert.alert(
      'ยืนยันการลบ',
      `ต้องการลบรายการสอบวิชา "${subjectName}" หรือไม่?`,
      [
        { text: 'ยกเลิก', style: 'cancel' },
        {
          text: 'ลบ',
          style: 'destructive',
          onPress: async () => {
            const uid = auth.currentUser.uid;
            try {
              await remove(ref(db, `exams/${uid}/${examId}`));
            } catch (err) {
              Alert.alert('เกิดข้อผิดพลาด', err.message);
            }
          },
        },
      ]
    );
  };
  
  return (
    <View style={styles.container}>
      {/* Tabs */}
      <View style={styles.filterTab}>
        <TouchableOpacity
          style={[styles.filterItem, activeTab === 'เรียน' && styles.filterActive]}
          onPress={() => setActiveTab('เรียน')}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, activeTab === 'เรียน' && styles.filterTextActive]}>
            ตารางเรียน
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterItem, activeTab === 'สอบ' && styles.filterActive]}
          onPress={() => setActiveTab('สอบ')}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, activeTab === 'สอบ' && styles.filterTextActive]}>
            ตารางสอบ
          </Text>
        </TouchableOpacity>

        {/* ปุ่มเพิ่มวิชาเรียน */}
        {activeTab === 'เรียน' && (
          <TouchableOpacity
            style={styles.addBtnInline}
            onPress={() => setShowModal(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.addBtnInlineText}>＋ เพิ่มวิชาเรียน</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView>
        {activeTab === 'เรียน' ? (
          // --- หน้าตารางเรียนแบบเดิมของคุณ ---
          DAYS.map((d) => {
            const dayData = data?.[d.key] || {};
            const list = Object.keys(dayData).map(key => ({ id: key, ...dayData[key] }))
              .sort((a, b) => {
                const timeA = a.start.split(':').map(Number);
                const timeB = b.start.split(':').map(Number);
                const minutesA = timeA[0] * 60 + timeA[1];
                const minutesB = timeB[0] * 60 + timeB[1];
                return minutesA - minutesB;
              }
            );

            return (
              <View key={d.key} style={[styles.dayCard, { backgroundColor: d.color }]}>
                <Text style={styles.day}>{d.label}</Text>
  
                {list.length === 0 ? (
                  <Text style={styles.empty}>ยังไม่มีวิชาเรียนในวันนี้</Text>
                ) : (
                  list.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.subjectCard}
                      activeOpacity={0.7}
                      onPress={() => {
                        Alert.alert(
                          item.subject,
                          `รหัสวิชา: ${item.code}\nเวลา: ${item.start} - ${item.end}\nห้อง: ${item.room}`,
                          [
                            { text: 'ยกเลิก', style: 'cancel' },
                            {
                              text: 'แก้ไข',
                              onPress: () => {
                                setEditingItem(item);
                                setEditingDay(d.key);
                                setEditingId(item.id);
                                setSubject(item.subject);
                                setCode(item.code);
                                setRoom(item.room);
                                setDay(d.key);
                                setStart(item.start);
                                setEnd(item.end);
                                setShowEditModal(true);
                              },
                            },
                            {
                              text: 'ลบ',
                              style: 'destructive',
                              onPress: () => handleDelete(item.id, d.key, item.subject, item.code)
                            },
                          ]
                        );
                      }}
                    >
                      <Text style={styles.subject}>{item.subject}</Text>
                      <Text style={styles.code}>{item.code}</Text>
                      <Text style={styles.timeRoom}>⏰ {item.start} - {item.end}  📍 {item.room}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            );  
          })
        ) : (
          // --- หน้าตารางสอบ (ตามรูปภาพ) ---
          <View style={styles.examContainer}>
            {/* ส่วนแสดงรายการสอบ */}
            {Object.keys(examData).map((key) => {
              const exam = examData[key];
              return (
                <TouchableOpacity 
                  key={key} 
                  style={styles.examCard}
                  onPress={() => {
                    Alert.alert(
                      exam.subject,
                      `จัดการข้อมูลการสอบวิชา ${exam.code}`,
                      [
                        { text: 'ยกเลิก', style: 'cancel' },
                        { 
                          text: 'แก้ไข', 
                          onPress: () => {
                            setEditingExamId(key);
                            setExamSubject(exam.subject);
                            setExamCode(exam.code);
                            setExamRoom(exam.room);
                            setExamDate(exam.date);
                            setExamStart(exam.start);
                            setExamEnd(exam.end);
                            setExamNote(exam.note || '');
                            setShowEditExamModal(true);
                          } 
                        },
                        { 
                          text: 'ลบ', 
                          style: 'destructive', 
                          onPress: () => handleDeleteExam(key, exam.subject) 
                        }
                      ]
                    );
                  }}
                >
                  <Text style={styles.examSubject}>{exam.subject}</Text>
                  <Text style={styles.examCode}>{exam.code}</Text>
                  <Text style={styles.examDetail}>🕒 {exam.date} {exam.start} - {exam.end}</Text>
                  <Text style={styles.examDetail}>📍 {exam.room}</Text>
                </TouchableOpacity>
              );
            })}

            {/* ปุ่มเพิ่มตารางสอบแบบในรูป */}
            <TouchableOpacity 
              style={styles.addExamCard} 
              onPress={() => setShowExamModal(true)}
            >
              <Text style={styles.addExamText}>＋ เพิ่มรายวิชาสอบ</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Modal */}
      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>เพิ่มรายวิชาเรียน</Text>

            <TextInput style={styles.input} placeholder="ชื่อวิชา" value={subject} onChangeText={setSubject} />
            <TextInput style={styles.input} placeholder="รหัสวิชา" value={code} onChangeText={setCode} />
            <TextInput style={styles.input} placeholder="ห้องเรียน" value={room} onChangeText={setRoom} />
            
            {/* วันเรียน Dropdown */}
            <TouchableOpacity style={styles.input} onPress={() => setShowDayPicker(true)}>
              <Text style={styles.pickerText}>
                {day ? DAYS.find(d => d.key === day)?.label || day : 'เลือกวันเรียน'}
              </Text>
            </TouchableOpacity>

            {/* เวลา Dropdown */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity 
                style={[styles.input, { flex: 1 }]} 
                onPress={() => setShowStartPicker(true)}
              >
                <Text style={styles.pickerText}>{start || 'เวลาเริ่ม'}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.input, { flex: 1 }]} 
                onPress={() => setShowEndPicker(true)}
              >
                <Text style={styles.pickerText}>{end || 'เวลาจบ'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowModal(false);
                  setSubject('');
                  setCode('');
                  setRoom('');
                  setStart('');
                  setEnd('');
                  setDay('monday');
                }}
              >
                <Text style={styles.modalCancelText}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleAdd}>
                <Text style={styles.modalSaveText}>เพิ่ม</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      
      {/* Edit Modal */}
      <Modal visible={showEditModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>แก้ไขรายวิชาเรียน</Text>

            <TextInput style={styles.input} placeholder="ชื่อวิชา" value={subject} onChangeText={setSubject} />
            <TextInput style={styles.input} placeholder="รหัสวิชา" value={code} onChangeText={setCode} />
            <TextInput style={styles.input} placeholder="ห้องเรียน" value={room} onChangeText={setRoom} />
            
            {/* วันเรียน Dropdown */}
            <TouchableOpacity style={styles.input} onPress={() => setShowDayPicker(true)}>
              <Text style={styles.pickerText}>
                {day ? DAYS.find(d => d.key === day)?.label || day : 'เลือกวันเรียน'}
              </Text>
            </TouchableOpacity>

            {/* เวลา Dropdown */}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity 
                style={[styles.input, { flex: 1 }]} 
                onPress={() => setShowStartPicker(true)}
              >
                <Text style={styles.pickerText}>{start || 'เวลาเริ่ม'}</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.input, { flex: 1 }]} 
                onPress={() => setShowEndPicker(true)}
              >
                <Text style={styles.pickerText}>{end || 'เวลาจบ'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowEditModal(false);
                  setSubject('');
                  setCode('');
                  setRoom('');
                  setStart('');
                  setEnd('');
                  setDay('monday');
                  setEditingItem(null);
                  setEditingDay('');
                  setEditingId('');
                }}
              >
                <Text style={styles.modalCancelText}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleUpdate}>
                <Text style={styles.modalSaveText}>บันทึก</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showDayPicker} transparent animationType="fade">
        <TouchableOpacity 
          style={styles.pickerOverlay} 
          activeOpacity={1}
          onPress={() => setShowDayPicker(false)}
        >
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerTitle}>เลือกวันเรียน</Text>
            <ScrollView style={styles.pickerList}>
              {DAYS.map((d) => (
                <TouchableOpacity
                  key={d.key}
                  style={[
                    styles.pickerItem,
                    day === d.key && styles.pickerItemSelected
                  ]}
                  onPress={() => {
                    setDay(d.key);
                    setShowDayPicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerItemText,
                    day === d.key && styles.pickerItemTextSelected
                  ]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity 
              style={styles.pickerCloseBtn}
              onPress={() => setShowDayPicker(false)}
            >
              <Text style={styles.pickerCloseText}>ปิด</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* --- ปฏิทินเลือกวันที่ --- */}
      <DateTimePickerModal
        isVisible={showDatePicker}
        mode="date"
        onConfirm={(date) => {
          setExamDate(date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }));
          setShowDatePicker(false);
        }}
        onCancel={() => setShowDatePicker(false)}
      />

      {/* --- ตัวเลือกเวลาเริ่ม (ใช้ร่วมกัน 2 แท็บ) --- */}
      <DateTimePickerModal
        isVisible={showStartPicker}
        mode="time"
        is24Hour={true}
        onConfirm={(date) => {
          const time = date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
          if (activeTab === 'เรียน') setStart(time);
          else setExamStart(time);
          setShowStartPicker(false);
        }}
        onCancel={() => setShowStartPicker(false)}
      />

      {/* --- ตัวเลือกเวลาจบ (ใช้ร่วมกัน 2 แท็บ) --- */}
      <DateTimePickerModal
        isVisible={showEndPicker}
        mode="time"
        is24Hour={true}
        onConfirm={(date) => {
          const time = date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
          if (activeTab === 'เรียน') setEnd(time);
          else setExamEnd(time);
          setShowEndPicker(false);
        }}
        onCancel={() => setShowEndPicker(false)}
      />

      {/* Exam Modal (เพิ่มตารางสอบ) */}
      <Modal visible={showExamModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modal, { paddingHorizontal: 25 }]}>
            <Text style={[styles.modalTitle, { fontSize: 22, marginBottom: 25 }]}>เพิ่มรายวิชาสอบ</Text>

            <TextInput style={styles.input} placeholder='ชื่อวิชา' value={examSubject} onChangeText={setExamSubject} />

            <TextInput style={styles.input} placeholder='รหัสวิชา' value={examCode} onChangeText={setExamCode} />

            <TextInput style={styles.input} placeholder='ห้องสอบ' value={examRoom} onChangeText={setExamRoom} />

            <TouchableOpacity 
              style={[styles.input, { justifyContent: 'center' }]} 
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={{ color: examDate ? '#000' : '#999', fontSize: 15 }}>
                {examDate || 'วันที่สอบ'}
              </Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 15 }}>
              <View style={{ flex: 1 }}>
                <TouchableOpacity style={[styles.input, { justifyContent: 'center' }]} onPress={() => setShowStartPicker(true)}>
                  <Text style={{ color: examStart ? '#000' : '#999' }}>{examStart || 'เวลาเริ่ม'}</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1 }}>
                <TouchableOpacity style={[styles.input, { justifyContent: 'center' }]} onPress={() => setShowEndPicker(true)}>
                  <Text style={{ color: examEnd ? '#000' : '#999' }}>{examEnd || 'เวลาจบ'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TextInput placeholder='หมายเหตุ'
              style={[styles.input, { height: 80, textAlignVertical: 'top', paddingTop: 10 }]} 
              multiline
              value={examNote}
              onChangeText={setExamNote}
            />

            <View style={[styles.modalActions, { marginTop: 20 }]}>
              <TouchableOpacity 
                style={[styles.modalCancelBtn, { backgroundColor: '#e0e0e0', borderWidth: 0 }]}
                onPress={() => setShowExamModal(false)}
              >
                <Text style={{ color: '#000', fontWeight: 'bold' }}>ยกเลิก</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleAddExam}>
                <Text style={styles.modalSaveText}>เพิ่ม</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Exam Modal (แก้ไขตารางสอบ) */}
      <Modal visible={showEditExamModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modal, { paddingHorizontal: 25 }]}>
            <Text style={[styles.modalTitle, { fontSize: 22, marginBottom: 25, color: '#f472b6' }]}>
              แก้ไขข้อมูลการสอบ
            </Text>

            <TextInput 
              style={styles.input} 
              placeholder='ชื่อวิชา' 
              value={examSubject} 
              onChangeText={setExamSubject} 
            />

            <TextInput 
              style={styles.input} 
              placeholder='รหัสวิชา' 
              value={examCode} 
              onChangeText={setExamCode} 
            />

            <TextInput 
              style={styles.input} 
              placeholder='ห้องสอบ' 
              value={examRoom} 
              onChangeText={setExamRoom} 
            />

            <TouchableOpacity 
              style={[styles.input, { justifyContent: 'center' }]} 
              onPress={() => setShowDatePicker(true)}
            >
              <Text style={{ color: examDate ? '#000' : '#999', fontSize: 15 }}>
                {examDate || 'วันที่สอบ'}
              </Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 15 }}>
              <View style={{ flex: 1 }}>
                <TouchableOpacity 
                  style={[styles.input, { justifyContent: 'center' }]} 
                  onPress={() => setShowStartPicker(true)}
                >
                  <Text style={{ color: examStart ? '#000' : '#999' }}>
                    {examStart || 'เวลาเริ่ม'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1 }}>
                <TouchableOpacity 
                  style={[styles.input, { justifyContent: 'center' }]} 
                  onPress={() => setShowEndPicker(true)}
                >
                  <Text style={{ color: examEnd ? '#000' : '#999' }}>
                    {examEnd || 'เวลาจบ'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <TextInput 
              placeholder='หมายเหตุ'
              style={[styles.input, { height: 80, textAlignVertical: 'top', paddingTop: 10 }]} 
              multiline
              value={examNote}
              onChangeText={setExamNote}
            />

            <View style={[styles.modalActions, { marginTop: 20 }]}>
              <TouchableOpacity 
                style={[styles.modalCancelBtn, { backgroundColor: '#e0e0e0', borderWidth: 0 }]}
                onPress={() => {
                  setShowEditExamModal(false);
                  setEditingExamId(null);
                  // ล้างค่าเพื่อให้ Modal เพิ่มข้อมูลในครั้งหน้าว่าง
                  setExamSubject('');
                  setExamCode('');
                  setExamRoom('');
                  setExamDate('');
                  setExamStart('');
                  setExamEnd('');
                  setExamNote('');
                }}
              >
                <Text style={{ color: '#000', fontWeight: 'bold' }}>ยกเลิก</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.modalSaveBtn, { backgroundColor: '#f472b6' }]} 
                onPress={handleUpdateExam}
              >
                <Text style={styles.modalSaveText}>อัปเดต</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>


    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#f8f9fa', 
    paddingTop: 55,
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  tabs: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 8, 
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  tabActive: { 
    backgroundColor: '#ffd6eb', 
    paddingHorizontal: 14,
    paddingVertical: 8, 
    borderRadius: 12,
    shadowColor: '#f472b6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  tabActiveText: {
    color: '#c2255c',
    fontWeight: 'bold',
    fontSize: 14,
  },
  tab: { 
    backgroundColor: '#e9ecef', 
    paddingHorizontal: 14,
    paddingVertical: 8, 
    borderRadius: 12,
  },
  tabText: {
    color: '#6c757d',
    fontWeight: '500',
    fontSize: 14,
  },
  addBtn: { 
    marginLeft: 'auto', 
    backgroundColor: '#cce3ff', 
    paddingHorizontal: 16,
    paddingVertical: 8, 
    borderRadius: 12,
    shadowColor: '#4dabf7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  addBtnText: {
    color: '#1971c2',
    fontWeight: 'bold',
    fontSize: 13,
  },

  dayCard: { 
    borderRadius: 20, 
    padding: 16, 
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  day: { 
    fontWeight: 'bold', 
    fontSize: 18,
    marginBottom: 12,
    color: '#2d3436',
  },
  empty: { 
    color: '#95a5a6',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 12,
  },

  subjectCard: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: '#f472b6',
  },
  subject: { 
    fontWeight: 'bold',
    fontSize: 16,
    color: '#2d3436',
    marginBottom: 6,
  },
  code: {
    fontSize: 14,
    color: '#636e72',
    marginBottom: 8,
    fontWeight: '500',
  },
  timeRoom: {
    fontSize: 13,
    color: '#74b9ff',
    fontWeight: '500',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modal: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: { 
    fontWeight: 'bold', 
    fontSize: 20, 
    marginBottom: 20,
    color: '#2d3436',
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#ffe4f1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#ffd6eb',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  modalCancelBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#e9ecef',
    borderWidth: 1,
    borderColor: '#dee2e6',
  },
  modalCancelText: {
    color: '#495057',
    fontWeight: '600',
    fontSize: 15,
  },
  modalSaveBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#f472b6',
    shadowColor: '#f472b6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  modalSaveText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  pickerText: {
    color: '#2d3436',
    fontSize: 15,
    fontWeight: '500',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerContainer: {
    width: '75%',
    maxHeight: '65%',
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  pickerTitle: {
    fontWeight: 'bold',
    fontSize: 18,
    marginBottom: 16,
    textAlign: 'center',
    color: '#2d3436',
  },
  pickerList: {
    maxHeight: 300,
  },
  pickerItem: {
    padding: 14,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  pickerItemSelected: {
    backgroundColor: '#f472b6',
    borderColor: '#f472b6',
    shadowColor: '#f472b6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  pickerItemText: {
    fontSize: 15,
    color: '#495057',
    fontWeight: '500',
  },
  pickerItemTextSelected: {
    color: '#fff',
    fontWeight: 'bold',
  },
  pickerCloseBtn: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: '#e9ecef',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#dee2e6',
  },
  pickerCloseText: {
    fontWeight: 'bold',
    color: '#495057',
    fontSize: 15,
  },
  examContainer: {
    paddingBottom: 20,
  },
  examCard: {
    backgroundColor: '#fff0f9', // สีชมพูอ่อนแบบในรูป
    borderRadius: 15,
    padding: 16,
    marginBottom: 15,
  },
  examSubject: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  examCode: {
    fontSize: 14,
    color: '#333',
    marginVertical: 2,
  },
  examDetail: {
    fontSize: 13,
    color: '#555',
    marginTop: 2,
  },
  addExamCard: {
    backgroundColor: '#f1f3f5', // สีเทาอ่อนแบบในรูป
    borderRadius: 15,
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: '#ced4da',
  },
  addExamText: {
    color: '#868e96',
    fontSize: 16,
    fontWeight: '500',
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 5,
    marginTop: 5,
  },
  // พื้นหลังมืดๆ ด้านหลัง Modal
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  // กล่องสีขาวที่บรรจุรายการวันที่
  pickerContainer: {
    width: '80%',
    maxHeight: '60%',
    backgroundColor: '#fff',
    borderRadius: 20,
    overflow: 'hidden',
  },
  pickerTitle: {
    padding: 16,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    backgroundColor: '#f8f9fa',
    color: '#2d3436',
  },
  pickerList: {
    paddingHorizontal: 10,
  },
  // รายการแต่ละวัน
  pickerItem: {
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f3f5',
    alignItems: 'center',
  },
  // เมื่อกดเลือก (Highlight)
  pickerItemSelected: {
    backgroundColor: '#fff0f6',
  },
  pickerItemText: {
    fontSize: 16,
    color: '#495057',
  },
  pickerItemTextSelected: {
    color: '#f472b6',
    fontWeight: 'bold',
  },
  // ปุ่มปิด
  pickerCloseBtn: {
    padding: 15,
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  pickerCloseText: {
    color: '#f472b6',
    fontWeight: 'bold',
  },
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
