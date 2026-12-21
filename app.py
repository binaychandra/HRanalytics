# Standard Library Imports
from flask import ( Flask, abort, jsonify, render_template, request,
                    url_for,
                    session,
                    redirect)
import pandas as pd
from utilities.langhelper import chat_response, summary_extractor_from_df, chat_with_df, generate_graphdata
from utilities.plotting import (get_validation_json, 
                                badges_get_pillar_dougnutdata, 
                                badges_get_badgecompletion_monthwise, 
                                get_wfrankwise_countmom, 
                                get_lst_topdepartment, 
                                get_wfrankwise_count,
                                get_topfive_badgetitle)
import sqlite3
import json
import truststore
truststore.inject_into_ssl()

app = Flask(__name__, static_url_path='/static', template_folder='static/templates')
app.secret_key = 'test'

# Datasets that can be picked on the Home page (and queried from SQLite)
ALLOWED_TABLES = ('workforce', 'badges')
# Entries of the left ribbon in the workspace; 'miscellaneous' is a cross-table page, not a table
WORKSPACE_DATASETS = {'workforce': 'Workforce', 'badges': 'Badges', 'miscellaneous': 'Misc'}
# Database column names shown under a different label in the UI
DISPLAY_COLUMN_NAMES = {'GUI': 'EmpID'}
# Entries of the right ribbon in the workspace
WORKSPACE_VIEWS = ('data', 'validate', 'chat')


def _read_table(table_name):
    """Read a whitelisted table from the SQLite database into a DataFrame."""
    if table_name not in ALLOWED_TABLES:
        abort(404)
    con = sqlite3.connect("database.db")
    try:
        return pd.read_sql_query(f"SELECT * from {table_name}", con)
    finally:
        con.close()


def _table_info(df):
    n_gui = df.GUI.nunique() if 'GUI' in df.columns else 'EmpID not Found'
    return {'n_rows': df.shape[0], 'n_cols': df.shape[1], 'unique_gui': n_gui}


def _data_context(dataset):
    """Context for the 'Data' view: the table rendered as HTML for DataTables."""
    df = _read_table(dataset)
    html_table = df.rename(columns=DISPLAY_COLUMN_NAMES).to_html(index=False, table_id=f'dtable_{dataset}', classes='display nowrap table table-bordered table-striped table-condensed small p-1', justify='left')
    html_table = html_table.replace('<thead>', '<thead class="thead-light" style="top: 0;position: sticky;">')
    return {'table_html': html_table, 'table_info': _table_info(df)}


def _workforce_validation_context():
    gpt_response = summary_extractor_from_df("""{
                                                    "male": 56,
                                                    "female": 44
                                                    }""")
    return {
        'json_data': get_validation_json('workforce'),
        'json_empdist': get_wfrankwise_countmom(),
        'lst_topfive_dept': get_lst_topdepartment(),
        'json_rankwise_empdist': get_wfrankwise_count(),
        'aicontent_genderanalysis': gpt_response,
    }


def _badges_validation_context():
    return {
        'json_data': get_validation_json('badges'),
        'json_pillar_data': badges_get_pillar_dougnutdata(),
        'json_badgecompletion_data': badges_get_badgecompletion_monthwise(),
        'lst_topfive_badgetitle': get_topfive_badgetitle(),
    }


VALIDATION_CONTEXTS = {
    'workforce': _workforce_validation_context,
    'badges': _badges_validation_context,
}


@app.route("/workspace")
def workspace_index():
    """Open the workspace on the first dataset chosen on the Home page."""
    tbl_selected = session.get('tbl_selected', [])
    if not tbl_selected:
        return redirect(url_for('hometest'))
    return redirect(url_for('workspace', dataset=tbl_selected[0], view=request.args.get('view', 'data')))


@app.route("/workspace/<dataset>")
def workspace(dataset):
    """One page per dataset: the right ribbon switches between Data, Validate and Ask Bot."""
    if dataset not in WORKSPACE_DATASETS:
        abort(404)
    tbl_selected = session.get('tbl_selected', [])
    view = request.args.get('view', 'data')
    if view not in WORKSPACE_VIEWS:
        view = 'data'

    if dataset in ALLOWED_TABLES and dataset not in tbl_selected:
        # Dataset was not chosen on the Home page
        if not tbl_selected:
            return redirect(url_for('hometest'))
        return redirect(url_for('workspace', dataset=tbl_selected[0], view=view))

    is_table = dataset in ALLOWED_TABLES
    if not is_table:
        view = 'validate'

    context = dict(dataset=dataset,
                   dataset_label=WORKSPACE_DATASETS[dataset],
                   is_table=is_table,
                   view=view,
                   active_dataset=dataset,
                   active_view=view,
                   req_tables=tbl_selected,
                   start_date=session.get('start_date', ''),
                   end_date=session.get('end_date', ''),
                   show_sidebar=True,
                   show_ribbon=True)
    if is_table:
        context.update(_data_context(dataset))
        context.update(VALIDATION_CONTEXTS[dataset]())
    return render_template("workspace.html", **context)


# Old page addresses still work and open the matching workspace view
@app.route("/data.html")
@app.route("/data")
@app.route("/chat")
def legacy_data():
    return redirect(url_for('workspace_index', view='chat' if request.path == '/chat' else 'data'))


@app.route("/stats.html")
@app.route("/validation")
def legacy_stats():
    return redirect(url_for('workspace_index', view='validate'))


@app.route("/validate_<dataset>")
def legacy_validate(dataset):
    if dataset not in WORKSPACE_DATASETS:
        abort(404)
    return redirect(url_for('workspace', dataset=dataset, view='validate'))


@app.route("/get_llmresponse")
def get_bot_response():
    user_message = request.args.get('msg')

    dd_table_selected = request.args.get('table_selected')
    # tbl_selected = session.get('tbl_selected', [])
    # dd_table_name = tbl_selected[int(dd_table_selected)-1]

    print(f"user message and table selected : {user_message}, {dd_table_selected}")
    print(f"request args : {request.args.get('msg')}")
    response_usrmsg = chat_with_df(user_message, table_name = dd_table_selected)
    #response_usrmsg = "This is default message.."
    return response_usrmsg

@app.route("/get_val_llmresponse")
def get_bot_valresponse():
    user_message = request.args.get('msg')
    print(user_message)
    table_selected = request.args.get('table_selected')

    print(f"user message and table selected : {user_message}, {table_selected}")
    print(f"request args : {request.args.get('msg')}")

    try:
        llm_response_dict = generate_graphdata(user_message, table_name = table_selected)
    except Exception as e:
        llm_response_dict = dict(success=False, 
                                chart_type='text', 
                                chart_label=None,
                                chart_json_data=None,
                                text_to_display="Exception : Some error occured while processing"+str(e)[:25] + "..")
    
    print(llm_response_dict)
    output_gendata = json.dumps(llm_response_dict)
    #return jsonify(data = output_gendata)
    return output_gendata

@app.route("/survey", methods=['GET', 'POST'])
def survey():
    return render_template("survey_display.html")

@app.route("/dashboard.html", methods=['GET', 'POST'])
@app.route("/dashboard", methods=['GET', 'POST'])
def performance_dashboard():
    performace_bi_dashboard_url = "https://www.stat.uci.edu/what-is-statistics/"
    performance_dash_url = "https://app.powerbi.com/groups/ad52a134-fd92-4820-96e1-d80e85753c96/reports/4f463277-90a7-414e-a2d5-a319f83a7f29/ReportSection?openReportSource=ReportInvitation&ctid=5b973f99-77df-4beb-b27d-aa0c70b8482c&experience=power-bi"
    return render_template('dashboard.html', iframe_url = performance_dash_url)

@app.route("/help.html")
@app.route("/help")
def help_page():
    """Documentation and architecture overview for business and technical readers."""
    return render_template("help.html")


@app.route("/home.html", methods=['GET', 'POST'])
@app.route("/home", methods=['GET', 'POST'])
def hometest():
    if request.method == 'GET':
        return render_template('home.html')
    
    elif request.method == 'POST':
        tbl_selected = [t for t in request.form.getlist('tbl_selected') if t in ALLOWED_TABLES]
        if not tbl_selected:
            return redirect(url_for('hometest'))
        session['start_date'] = request.form.get('calendar_value').split(":")[0]
        session['end_date'] = request.form.get('calendar_value').split(":")[1]
        session['tbl_selected'] = tbl_selected
        return redirect(url_for('workspace_index'))

@app.route("/", methods = ['GET'])
def home():
    return redirect(url_for('hometest'))
    
if __name__ == '__main__':
    # Port 5000 is taken by a local agent.exe on this machine
    app.run(debug=True, port=5001)
