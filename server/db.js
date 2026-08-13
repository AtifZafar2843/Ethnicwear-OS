const fs = require('fs');
const path = require('path');

const dbFilePath = path.join(__dirname, 'database.json');

// Default initial state
const defaultData = {
  users: [],
  karigars: [],
  parties: [],
  designs: [],
  design_items: [],
  stock_items: [],
  fabric_inward: [],
  fabric_procurement: [],
  orders: [],
  order_line_items: [],
  order_edit_history: [],
  fabric_issue: [],
  kitting_checklist: [],
  fabric_reconciliation: [],
  dyeing_approvals: [],
  qc_records: [],
  received_from_karigar: [],
  dispatch: [],
  counters: {
    user_id: 1,
    karigar_id: 1,
    party_id: 1,
    design_id: 1,
    design_item_id: 1,
    stock_item_id: 1,
    inward_id: 1,
    procurement_id: 1,
    line_item_id: 1,
    edit_id: 1,
    checklist_id: 1,
    reconciliation_id: 1,
    approval_id: 1,
    qc_id: 1,
    receive_id: 1,
    dispatch_id: 1
  }
};

let data = { ...defaultData };

function loadData() {
  if (fs.existsSync(dbFilePath)) {
    try {
      const content = fs.readFileSync(dbFilePath, 'utf8');
      data = JSON.parse(content);
      // Ensure all arrays exist
      for (const key of Object.keys(defaultData)) {
        if (!data[key]) {
          data[key] = Array.isArray(defaultData[key]) ? [] : { ...defaultData[key] };
        }
      }
    } catch (err) {
      console.error('Error reading database.json, starting fresh', err);
      data = { ...defaultData };
      saveData();
    }
  } else {
    saveData();
  }
}

function saveData() {
  fs.writeFileSync(dbFilePath, JSON.stringify(data, null, 2), 'utf8');
}

loadData();

module.exports = {
  getData: () => data,
  saveData,
  resetDb: () => {
    data = JSON.parse(JSON.stringify(defaultData));
    saveData();
  }
};
