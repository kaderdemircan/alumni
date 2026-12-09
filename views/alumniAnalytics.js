const escapeHtml = require('./escapeHtml');

const copy = {
    en: {
        analytics: 'Alumni Analytics', total: 'Total Alumni', graduation: 'Graduation Year',
        departments: 'Departments', faculties: 'Faculties', cities: 'Cities', countries: 'Countries',
        employment: 'Employment Status', employed: 'Employed', seeking: 'Looking for Work',
        unemployed: 'Unemployed and Not Looking', missing: 'Not Reported', empty: 'No data reported.',
        scope: 'Includes alumni accounts whose review is complete and existing alumni records.',
        percentage: 'Shares are calculated against all alumni, including unreported statuses.'
    },
    tr: {
        analytics: 'Mezun Analitiği', total: 'Toplam Mezun', graduation: 'Mezuniyet Yılı',
        departments: 'Bölümler', faculties: 'Fakülteler', cities: 'Şehirler', countries: 'Ülkeler',
        employment: 'Çalışma Durumu', employed: 'Çalışan', seeking: 'İş Arayan',
        unemployed: 'İşsiz ve İş Aramayan', missing: 'Belirtilmemiş', empty: 'Henüz veri bildirilmedi.',
        scope: 'Onaylanmış mezun hesapları ve mevcut mezun kayıtları dahildir.',
        percentage: 'Oranlar, çalışma durumunu belirtmeyenler dahil tüm mezunlar üzerinden hesaplanır.'
    }
};

function renderAnalytics(data, language) {
    const t = copy[language];
    const number = new Intl.NumberFormat(language);
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });

    function chart(key, showPercent = false) {
        const { values, missing } = data[key];
        const rows = values.map(item => ({ ...item, label: showPercent ? t[item.label] : item.label }));
        if (missing) rows.push({ label: t.missing, count: missing, missing: true });
        return `
            <section class="form-card analytics-card">
                <h2>${t[key]}</h2>
                ${showPercent ? `<p class="analytics-note">${t.percentage}</p>` : ''}
                ${data.total ? `<ul class="analytics-bars">${rows.map(item => {
                    const share = item.count / data.total;
                    return `<li>
                        <div class="analytics-label">
                            <span>${escapeHtml(item.label)}</span>
                            <span>${number.format(item.count)}${showPercent ? ` · ${percent.format(share)}` : ''}</span>
                        </div>
                        <div class="analytics-track" aria-hidden="true">
                            <div class="analytics-bar${item.missing ? ' analytics-bar--missing' : ''}" style="width:${share * 100}%"></div>
                        </div>
                    </li>`;
                }).join('')}</ul>` : `<p>${t.empty}</p>`}
            </section>`;
    }

    return `
        <section class="stat-card analytics-total">
            <h2 class="stat-label">${t.total}</h2>
            <p class="stat-value">${number.format(data.total)}</p>
            <p class="analytics-note">${t.scope}</p>
        </section>
        <div class="analytics-grid">
            ${chart('graduation')}
            ${chart('employment', true)}
            ${chart('departments')}
            ${chart('faculties')}
            ${chart('cities')}
            ${chart('countries')}
        </div>`;
}

module.exports = { renderAnalytics, analyticsLabels: copy };
