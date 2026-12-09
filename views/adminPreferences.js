const labels = {
    en: {
        panel: 'Admin Panel', overview: 'Overview', dashboard: 'Dashboard', manage: 'Manage',
        users: 'Users', announcements: 'Announcements', jobs: 'Jobs', review: 'Member Applications',
        profile: 'My Profile', settings: 'Settings', back: 'Back to Site', logout: 'Sign Out',
        reviewHelp: 'Check the application details against university records before approving.',
        none: 'There are no pending membership applications.', approved: 'Application approved.',
        rejected: 'Application rejected.', changed: 'This application has already been reviewed.',
        approve: 'Approve', reject: 'Reject', student: 'Student', alumni: 'Alumni',
        studentNumber: 'Student number', graduationYear: 'Graduation year',
        academicMatch: 'Academic records with this student number', noAcademicMatch: 'No matching academic record found.',
        details: 'Graduation details', name: 'Name', email: 'Email', role: 'Role',
        administrator: 'Administrator', city: 'City', birthday: 'Birthday', language: 'Language',
        theme: 'Theme', light: 'Light', dark: 'Dark', save: 'Save Settings', saved: 'Settings saved.',
        invalid: 'Choose a supported language and theme.', queue: 'Review pending applications',
        totalUsers: 'Total Users', applications: 'Applications', roleBreakdown: 'Role Breakdown',
        recentUsers: 'Recent Users', total: 'Total', allRoles: 'All accounts', posted: 'Published',
        activeOpen: 'Job board', submitted: 'Submitted',
        mailTest: 'Mail Test', services: 'External Services'
    },
    tr: {
        panel: 'Yönetim Paneli', overview: 'Genel Bakış', dashboard: 'Kontrol Paneli', manage: 'Yönetim',
        users: 'Kullanıcılar', announcements: 'Duyurular', jobs: 'İş İlanları', review: 'Üyelik Başvuruları',
        profile: 'Profilim', settings: 'Ayarlar', back: 'Siteye Dön', logout: 'Çıkış Yap',
        reviewHelp: 'Onaylamadan önce başvuru bilgilerini üniversite kayıtlarıyla karşılaştırın.',
        none: 'Bekleyen üyelik başvurusu yok.', approved: 'Başvuru onaylandı.',
        rejected: 'Başvuru reddedildi.', changed: 'Bu başvuru daha önce incelenmiş.',
        approve: 'Onayla', reject: 'Reddet', student: 'Öğrenci', alumni: 'Mezun',
        studentNumber: 'Öğrenci numarası', graduationYear: 'Mezuniyet yılı',
        academicMatch: 'Bu öğrenci numarasına ait akademik kayıtlar', noAcademicMatch: 'Eşleşen akademik kayıt bulunamadı.',
        details: 'Mezuniyet bilgileri', name: 'Ad Soyad', email: 'E-posta', role: 'Rol',
        administrator: 'Yönetici', city: 'Şehir', birthday: 'Doğum Tarihi', language: 'Dil',
        theme: 'Görünüm', light: 'Açık', dark: 'Koyu', save: 'Ayarları Kaydet', saved: 'Ayarlar kaydedildi.',
        invalid: 'Desteklenen bir dil ve görünüm seçin.', queue: 'Bekleyen başvuruları incele',
        totalUsers: 'Toplam Kullanıcı', applications: 'Başvurular', roleBreakdown: 'Rollere Göre Dağılım',
        recentUsers: 'Son Kullanıcılar', total: 'Toplam', allRoles: 'Tüm hesaplar', posted: 'Yayımlandı',
        activeOpen: 'İlan panosu', submitted: 'Gönderildi',
        mailTest: 'E-posta Testi', services: 'Dış Servisler'
    }
};

function adminPreferences({ language, theme }) {
    return { language, theme, t: labels[language] };
}

module.exports = adminPreferences;
