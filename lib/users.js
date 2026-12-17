// Hardcoded users (assignment allows this). Passwords are demo-only.
export const USERS = [
  { id: 'manager', name: 'Maya Rao', role: 'manager', password: 'manager123' },
  ...[
    ['priya', 'Priya Sharma'], ['arjun', 'Arjun Mehta'], ['neha', 'Neha Gupta'], ['rahul', 'Rahul Verma'],
    ['ananya', 'Ananya Iyer'], ['vikram', 'Vikram Singh'], ['sneha', 'Sneha Patel'], ['karan', 'Karan Malhotra'],
    ['divya', 'Divya Nair'], ['rohan', 'Rohan Das'], ['isha', 'Isha Kapoor'], ['aditya', 'Aditya Joshi'],
    ['meera', 'Meera Reddy'], ['sanjay', 'Sanjay Kumar'], ['kavya', 'Kavya Menon'], ['nikhil', 'Nikhil Bose'],
    ['pooja', 'Pooja Chawla'], ['manish', 'Manish Tiwari'], ['tara', 'Tara Fernandes'], ['varun', 'Varun Khanna'],
  ].map(([id, name]) => ({ id, name, role: 'employee', password: 'welcome123' })),
];
export const findUser = (id) => USERS.find((u) => u.id === id);
export const EMPLOYEES = USERS.filter((u) => u.role === 'employee');
export const publicUser = ({ id, name, role }) => ({ id, name, role });
