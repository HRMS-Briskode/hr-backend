// @ts-nocheck

const renderWFHActionHtml = ({
  title,
  subtitle,
  type = "info", // "success" | "rejected" | "info" | "error"
  statusBadge = null,
  wfh = null,
  clientUrl = process.env.CLIENT_URL,
  companyName = "Briskode Technology",
}) => {
  let accentColor = "#0f172a";
  let iconSvg = "";

  if (type === "success") {
    accentColor = "#16a34a";
    iconSvg = `
      <div style="width: 52px; height: 52px; border-radius: 50%; background-color: #f0fdf4; border: 2px solid #bbf7d0; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px auto;">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </div>`;
  } else if (type === "rejected") {
    accentColor = "#dc2626";
    iconSvg = `
      <div style="width: 52px; height: 52px; border-radius: 50%; background-color: #fef2f2; border: 2px solid #fecaca; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px auto;">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </div>`;
  } else if (type === "error") {
    accentColor = "#b91c1c";
    iconSvg = `
      <div style="width: 52px; height: 52px; border-radius: 50%; background-color: #fef2f2; border: 2px solid #fecaca; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px auto;">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#b91c1c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>`;
  } else {
    accentColor = "#0284c7";
    iconSvg = `
      <div style="width: 52px; height: 52px; border-radius: 50%; background-color: #f0f9ff; border: 2px solid #bae6fd; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px auto;">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="16" x2="12" y2="12"></line>
          <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
      </div>`;
  }

  let wfhDetailsHtml = "";
  if (wfh) {
    const empName = `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim() || "Employee";
    const empId = wfh.employee?.employeeId ? ` (${wfh.employee.employeeId})` : "";
    const startDateStr = new Date(wfh.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const endDateStr = new Date(wfh.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    const days = wfh.numberOfDays || 1;

    wfhDetailsHtml = `
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 24px 0; text-align: left; font-size: 13px;">
        <tr>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #64748b; font-weight: 600; width: 35%;">Employee</td>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #0f172a; font-weight: 700;">${empName}${empId}</td>
        </tr>
        <tr>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #64748b; font-weight: 600;">Request Type</td>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #0f172a; font-weight: 600;">Work From Home (WFH)</td>
        </tr>
        <tr>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #64748b; font-weight: 600;">Duration</td>
          <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #0f172a; font-weight: 600;">${days} Day${days > 1 ? "s" : ""} (${startDateStr} &mdash; ${endDateStr})</td>
        </tr>
        ${
          wfh.reason
            ? `<tr>
                <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #64748b; font-weight: 600;">Reason</td>
                <td style="padding: 12px 18px; border-bottom: 1px solid #edf2f7; color: #334155;">${wfh.reason}</td>
              </tr>`
            : ""
        }
        ${
          statusBadge
            ? `<tr>
                <td style="padding: 12px 18px; color: #64748b; font-weight: 600;">Status</td>
                <td style="padding: 12px 18px;">
                  <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; ${
                    statusBadge === "Approved"
                      ? "background-color: #dcfce7; color: #15803d;"
                      : statusBadge === "Rejected"
                      ? "background-color: #fee2e2; color: #b91c1c;"
                      : "background-color: #f1f5f9; color: #475569;"
                  }">${statusBadge}</span>
                </td>
              </tr>`
            : ""
        }
      </table>
    `;
  }

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${title} | ${companyName} HRMS</title>
      <style>
        body {
          margin: 0;
          padding: 40px 16px;
          background-color: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          -webkit-font-smoothing: antialiased;
          color: #0f172a;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 80vh;
        }
        .card {
          width: 100%;
          max-width: 520px;
          background-color: #ffffff;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          text-align: center;
        }
        .accent-bar {
          height: 4px;
          background-color: ${accentColor};
        }
        .content {
          padding: 36px 32px 32px;
        }
        .header-title {
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          color: #64748b;
          margin-bottom: 16px;
        }
        h1 {
          font-size: 22px;
          font-weight: 700;
          color: #0f172a;
          margin: 0 0 10px 0;
          letter-spacing: -0.3px;
        }
        p.subtitle {
          font-size: 14px;
          color: #64748b;
          line-height: 1.55;
          margin: 0 auto;
          max-width: 440px;
        }
        .btn {
          display: inline-block;
          background-color: #0f172a;
          color: #ffffff !important;
          text-decoration: none;
          font-size: 14px;
          font-weight: 600;
          padding: 11px 26px;
          border-radius: 8px;
          transition: background-color 0.15s ease;
          margin-top: 8px;
        }
        .btn:hover {
          background-color: #1e293b;
        }
        .footer {
          background-color: #fafbfc;
          padding: 16px 32px;
          border-top: 1px solid #edf2f7;
          font-size: 12px;
          color: #94a3b8;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="accent-bar"></div>
        <div class="content">
          <div class="header-title">${companyName} &bull; HRMS</div>
          ${iconSvg}
          <h1>${title}</h1>
          <p class="subtitle">${subtitle}</p>
          ${wfhDetailsHtml}
          <div>
            <a href="${clientUrl}/dashboard" class="btn">Open HRMS Portal &rarr;</a>
          </div>
        </div>
        <div class="footer">
          HR Management System &bull; Confidential &bull; ${new Date().getFullYear()}
        </div>
      </div>
    </body>
    </html>
  `;
};

module.exports = { renderWFHActionHtml };
